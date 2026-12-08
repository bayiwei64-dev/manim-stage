"""Manim subprocess execution helpers: CLI args, progress parsing, media lookup, and process-tree kill."""

from __future__ import annotations

import ast
import os
import re
import shutil
import signal
import subprocess
import sys
from pathlib import Path
from typing import Any

from app.config import RenderProfile
from app.i18n import DEFAULT_LANG, Lang, tr
from app.models.error import RenderError
from app.models.render import OutputFormat

try:
    import psutil  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore[assignment]

_ANIMATION_PROGRESS_RE = re.compile(r"Animation\s+(\d+)\s*:", re.IGNORECASE)
_TEX_WRITING_RE = re.compile(r"Writing\s+.+\s+to\s+.+\.tex", re.IGNORECASE)


def _manim_supports_encoder_option(manim_version: str) -> bool:
    """Return True if installed Manim CE version supports --encoder-option (>= 0.22)."""
    match = re.match(r"^\s*(\d+)\.(\d+)", manim_version or "")
    if not match:
        return False
    major, minor = int(match.group(1)), int(match.group(2))
    return (major, minor) >= (0, 22)


def _is_camera_background_target(target: ast.AST) -> bool:
    """Match ``self.camera.background_color`` or ``config.background_color``."""
    if not isinstance(target, ast.Attribute) or target.attr != "background_color":
        return False
    val = target.value
    if isinstance(val, ast.Name) and val.id == "config":
        return True
    return (
        isinstance(val, ast.Attribute)
        and val.attr == "camera"
        and isinstance(val.value, ast.Name)
        and val.value.id == "self"
    )


def strip_background_color_assignments(code: str) -> str:
    """Replace ``self.camera.background_color = ...`` with ``pass`` preserving exact line numbers.

    Why AST-based in-place line replacement instead of deleting lines or regex substitution:
    Manim ignores ``-t`` (transparent alpha) when the scene explicitly sets
    ``camera.background_color``. Replacing the assignment lines in place with ``pass`` keeps
    every subsequent line number identical to the user's editor and out-of-band SourceMap, so
    runtime tracebacks still jump to the exact faulty block or line.
    """
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return code

    lines_to_strip: list[tuple[int, int]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and any(
            _is_camera_background_target(t) for t in node.targets
        ):
            if node.lineno is not None:
                lines_to_strip.append((node.lineno, node.end_lineno or node.lineno))
        elif isinstance(node, ast.AnnAssign) and _is_camera_background_target(node.target):
            if node.lineno is not None:
                lines_to_strip.append((node.lineno, node.end_lineno or node.lineno))

    if not lines_to_strip:
        return code

    src_lines = code.splitlines(keepends=True)
    for start_ln, end_ln in lines_to_strip:
        first_idx = start_ln - 1
        if 0 <= first_idx < len(src_lines):
            orig = src_lines[first_idx]
            indent = orig[: len(orig) - len(orig.lstrip(" \t"))]
            eol = "\n" if orig.endswith("\n") else ""
            src_lines[first_idx] = (
                f"{indent}pass  # background stripped for transparent render{eol}"
            )
            for extra_ln in range(start_ln + 1, end_ln + 1):
                extra_idx = extra_ln - 1
                if 0 <= extra_idx < len(src_lines):
                    extra_eol = "\n" if src_lines[extra_idx].endswith("\n") else ""
                    src_lines[extra_idx] = f"{indent}# (continued){extra_eol}"

    return "".join(src_lines)


def count_animation_steps(code: str, scene_class_name: str | None = None) -> int:
    """Count total ``self.play(...)`` and ``self.wait(...)`` calls in the submitted scene AST."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return 0

    target_root: ast.AST = tree
    if scene_class_name:
        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef) and node.name == scene_class_name:
                target_root = node
                break

    count = 0
    for node in ast.walk(target_root):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.func.attr in ("play", "wait")
        ):
            count += 1
    return count


def parse_progress_from_log_line(
    line: str,
    current_progress: int,
    total_steps: int,
    output_format: OutputFormat = "mp4",
    lang: Lang = DEFAULT_LANG,
) -> tuple[int, str] | None:
    """Parse a single cleaned Manim log line into a ``(progress_pct, localized_stage)`` milestone."""
    anim_match = _ANIMATION_PROGRESS_RE.search(line)
    if anim_match:
        anim_idx = int(anim_match.group(1))
        denom = max(total_steps, anim_idx + 1)
        computed = 18 + int((anim_idx + 1) / denom * 70)
        next_prog = min(88, max(current_progress, computed))
        stage = tr(
            lang,
            f"Rendering animation {anim_idx + 1}/{denom}...",
            f"正在渲染第 {anim_idx + 1}/{denom} 段动画...",
        )
        return next_prog, stage

    lower = line.lower()
    if _TEX_WRITING_RE.search(line) or (
        "tex" in lower and ("compiling" in lower or "writing" in lower)
    ):
        return max(current_progress, 16), tr(
            lang,
            "Typesetting LaTeX math formulas...",
            "正在排版 LaTeX 数学公式...",
        )

    if "combining to movie file" in lower or "file ready at" in lower:
        if output_format == "gif":
            stage = tr(lang, "Encoding GIF animation...", "正在生成 GIF 动图...")
        elif output_format == "webm":
            stage = tr(lang, "Encoding transparent WebM video...", "正在封装透明 WebM 视频...")
        elif output_format == "png":
            stage = tr(lang, "Saving still frame PNG...", "正在导出静帧 PNG 图片...")
        else:
            stage = tr(lang, "Muxing MP4 video...", "正在封装导出视频文件...")
        return max(current_progress, 94), stage

    return None


def build_manim_command(
    python_executable: str,
    media_dir: Path,
    scene_file: Path,
    scene_class_name: str,
    profile: RenderProfile,
    out_name: str,
    disable_cache: bool,
    config_file: Path | None = None,
    manim_version: str = "",
) -> list[str]:
    """Build the Manim CE CLI invocation for the resolved render profile."""
    cmd = [
        python_executable,
        "-m",
        "manim",
        "render",
    ]
    if config_file is not None:
        cmd.extend(["-c", str(config_file)])
    cmd.extend(
        [
            str(scene_file),
            scene_class_name,
            "--resolution",
            profile.resolution,
            "--fps",
            str(profile.fps),
            "--media_dir",
            str(media_dir),
            "--output_file",
            out_name,
            "--progress_bar",
            "none",
            "--format",
            profile.output_format,
        ]
    )
    if profile.output_format == "png":
        cmd.append("-s")
    if profile.transparent:
        cmd.append("-t")
    if profile.output_format == "webm" and _manim_supports_encoder_option(manim_version):
        # VP9 alpha encoding defaults are very slow on CPU; these libvpx-vp9 flags keep
        # transparent WebM exports responsive while preserving alpha quality.
        cmd.extend(
            [
                "--encoder-option",
                "deadline=good",
                "--encoder-option",
                "cpu-used=4",
                "--encoder-option",
                "row-mt=1",
            ]
        )
    if disable_cache:
        cmd.append("--disable_caching")
    return cmd


def build_popen_kwargs(job_dir: Path, env: dict[str, str]) -> dict[str, Any]:
    """Build cross-platform Popen kwargs isolating the render subprocess in its own group.

    Why process-group isolation matters: Manim spawns external child processes (ffmpeg,
    pdflatex, dvisvgm). Isolating each render into its own process group / session lets
    ``kill_process_tree`` tear down the entire subtree cleanly on cancel, preemption, or
    timeout without affecting the backend server process itself.
    """
    popen_kwargs: dict[str, Any] = {
        "cwd": str(job_dir),
        "env": env,
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
        "text": True,
        "encoding": "utf-8",
        "errors": "replace",
        "bufsize": 1,
    }
    if sys.platform == "win32":
        popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP | getattr(
            subprocess, "CREATE_NO_WINDOW", 0
        )
    else:
        popen_kwargs["start_new_session"] = True
    return popen_kwargs


def kill_process_tree(proc: subprocess.Popen[Any] | None) -> None:
    """Force-terminate a render subprocess and all of its descendant processes.

    Why we cannot just call ``proc.terminate()``: terminating only the Python/Manim parent
    leaves spawned ``ffmpeg``, ``pdflatex``, or ``dvisvgm`` grandchildren alive holding file
    locks on Windows or pegging CPU in the background. On Windows we pair ``taskkill /F /T``
    with a ``psutil`` recursive sweep; on Unix we signal the process group via ``os.killpg``
    (SIGTERM then SIGKILL after 2s) with a ``psutil`` fallback.
    """
    if proc is None:
        return
    if proc.poll() is not None:
        return

    pid = proc.pid
    if sys.platform == "win32":
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(pid)],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=10,
                creationflags=creationflags,
                check=False,
            )
        except Exception:
            pass

        if psutil is not None:
            try:
                parent = psutil.Process(pid)
                children = parent.children(recursive=True)
                for child in children:
                    try:
                        child.kill()
                    except psutil.Error:
                        pass
                try:
                    parent.kill()
                except psutil.Error:
                    pass
                psutil.wait_procs(children + [parent], timeout=3)
            except psutil.Error:
                pass
    else:
        try:
            pgid = os.getpgid(pid)
            os.killpg(pgid, signal.SIGTERM)
            try:
                proc.wait(timeout=2.0)
            except subprocess.TimeoutExpired:
                os.killpg(pgid, signal.SIGKILL)
        except OSError:
            pass

        if psutil is not None and proc.poll() is None:
            try:
                parent = psutil.Process(pid)
                for child in parent.children(recursive=True):
                    try:
                        child.kill()
                    except psutil.Error:
                        pass
                parent.kill()
            except psutil.Error:
                pass

    if proc.poll() is None:
        try:
            proc.kill()
        except OSError:
            pass

    try:
        proc.wait(timeout=5.0)
    except (subprocess.TimeoutExpired, OSError):
        pass


def find_rendered_media(
    media_dir: Path,
    out_name: str,
    ext: OutputFormat,
    start_wall_time: float,
) -> Path | None:
    """Locate Manim's final rendered artifact under ``media/images`` (PNG) or ``media/videos``."""
    search_root = media_dir / "images" if ext == "png" else media_dir / "videos"
    if not search_root.is_dir():
        return None

    dot_ext = f".{ext}"
    target_filename = out_name if out_name.endswith(dot_ext) else f"{out_name}{dot_ext}"
    target_stem = Path(target_filename).stem
    exact_matches: list[Path] = []
    stem_matches: list[Path] = []
    recent_matches: list[Path] = []

    for media_file in search_root.rglob(f"*{dot_ext}"):
        if "partial_movie_files" in media_file.parts:
            continue
        try:
            stat = media_file.stat()
        except OSError:
            continue
        if stat.st_size <= 0:
            continue
        if media_file.name == target_filename:
            exact_matches.append(media_file)
        elif media_file.stem.startswith(target_stem):
            stem_matches.append(media_file)
        elif stat.st_mtime >= start_wall_time - 2.0:
            recent_matches.append(media_file)

    for bucket in (exact_matches, stem_matches, recent_matches):
        if bucket:
            bucket.sort(key=lambda p: p.stat().st_mtime, reverse=True)
            return bucket[0]
    return None


def publish_stage_label(ext: OutputFormat, lang: Lang) -> str:
    """Return localized status text while atomically publishing a finished render."""
    return {
        "gif": tr(lang, "Publishing GIF animation...", "正在发布 GIF 动图..."),
        "webm": tr(lang, "Publishing WebM video...", "正在发布 WebM 视频..."),
        "png": tr(lang, "Publishing still frame PNG...", "正在发布静帧 PNG..."),
        "mp4": tr(lang, "Publishing rendered video...", "正在发布渲染视频..."),
    }[ext]


def looks_like_partial_cache_corruption(log_text: str) -> bool:
    """Return True when Manim output indicates a truncated/corrupted partial_movie_files entry."""
    lower = (log_text or "").lower()
    if (
        "invaliddataerror" in lower
        or "invalid data found when processing input" in lower
        or "moov atom not found" in lower
    ):
        return True
    return "partial_movie_files" in lower and "error" in lower


def purge_partial_video_cache(media_dir: Path) -> tuple[int, int]:
    """Best-effort delete scratch video & partial_movie_files under ``media_dir/videos``.

    Keeps the ``videos`` directory itself (and sibling ``Tex`` / ``texts`` SVGs) intact.
    Returns ``(deleted_file_count, freed_bytes)``.
    """
    videos_dir = media_dir / "videos"
    if not videos_dir.is_dir():
        return 0, 0

    deleted_count = 0
    freed_bytes = 0
    for path in sorted(videos_dir.rglob("*"), key=lambda p: len(p.parts), reverse=True):
        try:
            if path.is_file() or path.is_symlink():
                size = path.stat().st_size if path.is_file() else 0
                path.unlink()
                deleted_count += 1
                freed_bytes += size
            elif path.is_dir():
                path.rmdir()
        except OSError:
            continue
    return deleted_count, freed_bytes


def remux_mp4_faststart(
    input_mp4: Path,
    env: dict[str, str],
    timeout: float = 15.0,
) -> Path:
    """Best-effort zero-reencode MP4 remux moving the ``moov`` atom to the front (+faststart).

    Why: Manim CE writes MP4 files with the ``moov`` index at EOF, which delays or breaks
    progressive playback in Safari, WeChat/Feishu previews, web embeds, and PowerPoint Online.
    Stream-copying (``-c copy``) finishes in milliseconds with zero quality loss, and any
    FFmpeg failure/timeout falls back safely to ``input_mp4`` so renders never fail.
    """
    ffmpeg = shutil.which("ffmpeg", path=env.get("PATH"))
    if not ffmpeg:
        return input_mp4

    fast_path = input_mp4.with_name(f"{input_mp4.stem}_faststart{input_mp4.suffix}")
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    try:
        completed = subprocess.run(
            [
                ffmpeg,
                "-y",
                "-i",
                str(input_mp4),
                "-c",
                "copy",
                "-movflags",
                "+faststart",
                str(fast_path),
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            env=env,
            timeout=timeout,
            creationflags=creationflags,
            check=False,
        )
        if completed.returncode == 0 and fast_path.is_file() and fast_path.stat().st_size > 0:
            return fast_path
    except Exception:
        pass

    try:
        if fast_path.exists():
            fast_path.unlink()
    except OSError:
        pass
    return input_mp4


def build_missing_media_error(ext: OutputFormat, combined_log: str, lang: Lang) -> RenderError:
    """Build a structured localized error when Manim exits 0 without producing media output."""
    label_en = {
        "mp4": "MP4 video",
        "gif": "GIF animation",
        "webm": "WebM video",
        "png": "PNG image",
    }[ext]
    label_zh = {
        "mp4": "MP4 视频",
        "gif": "GIF 动图",
        "webm": "WebM 视频",
        "png": "PNG 图片",
    }[ext]
    return RenderError(
        category="runtime",
        lineNumber=None,
        title=tr(
            lang,
            f"Rendered {label_en} file not found",
            f"未找到渲染输出的 {label_zh} 文件",
        ),
        detail=tr(
            lang,
            f"Manim exited cleanly, but no {label_en} output was found in the isolated workdir (the scene may have no animations).",
            f"Manim 进程正常退出，但未在隔离工作目录中找到生成的 {label_zh} 文件（可能场景中没有任何动画步骤）。",
        ),
        suggestion=tr(
            lang,
            "Ensure the timeline has at least one enabled animation or wait step and try again.",
            "请确保时间轴中至少包含 1 个启用的动画步骤（self.play 或 self.wait）后再试。",
        ),
        rawLog=combined_log[-8000:],
    )
