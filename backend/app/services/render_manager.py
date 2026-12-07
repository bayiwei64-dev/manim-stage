"""Render manager: L1 cache, multi-aspect, still PNG (-s), transparent WebM/GIF/PNG (-t), bilingual SSE."""

from __future__ import annotations

import ast
import asyncio
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
import uuid
from collections import OrderedDict, deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, AsyncIterator, Callable

from app.config import (
    CACHE_MAX_BYTES,
    CACHE_MAX_FILES,
    RenderProfile,
    WorkDirs,
    build_subprocess_env,
    ensure_work_dirs,
    resolve_render_profile,
)
from app.i18n import DEFAULT_LANG, Lang, tr
from app.models.error import RenderError
from app.models.render import (
    AspectRatio,
    CancelRenderResponse,
    OutputFormat,
    RenderJobSnapshot,
    RenderJobStatus,
    RenderQuality,
    RenderRequest,
    RenderSubmitResponse,
)
from app.services.env_doctor import EnvDoctor
from app.services.error_parser import parse_render_error, strip_ansi

try:
    import psutil  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore[assignment]

_ANIMATION_PROGRESS_RE = re.compile(r"Animation\s+(\d+)\s*:", re.IGNORECASE)
_TEX_WRITING_RE = re.compile(r"Writing\s+.+\s+to\s+.+\.tex", re.IGNORECASE)
_MAX_RETAINED_JOBS = 120
_TERMINAL_EVENTS = frozenset({"done", "error", "cancelled"})
_CACHED_SUFFIXES = frozenset({".mp4", ".gif", ".webm", ".png"})


def compute_content_hash(
    code: str,
    quality: str,
    manim_version: str,
    disable_cache_bypass: str = "",
    aspect_ratio: AspectRatio = "16:9",
    output_format: OutputFormat = "mp4",
    transparent: bool = False,
) -> str:
    """Compute a deterministic 64-char SHA-256 hex digest for L1 render caching."""
    payload = (
        f"{code}\0{quality}\0{aspect_ratio}\0{output_format}\0{int(transparent)}"
        f"\0{manim_version}\0{disable_cache_bypass}"
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _manim_supports_encoder_option(manim_version: str) -> bool:
    """Return True if installed Manim CE version supports --encoder-option (>= 0.22)."""
    match = re.match(r"^\s*(\d+)\.(\d+)", manim_version or "")
    if not match:
        return False
    major, minor = int(match.group(1)), int(match.group(2))
    return (major, minor) >= (0, 22)


def _is_camera_background_target(target: ast.AST) -> bool:
    """Match `self.camera.background_color` or `config.background_color`."""
    if not isinstance(target, ast.Attribute) or target.attr != "background_color":
        return False
    val = target.value
    if isinstance(val, ast.Name) and val.id == "config":
        return True
    if (
        isinstance(val, ast.Attribute)
        and val.attr == "camera"
        and isinstance(val.value, ast.Name)
        and val.value.id == "self"
    ):
        return True
    return False


def strip_background_color_assignments(code: str) -> str:
    """Replace `self.camera.background_color = ...` with `pass` while preserving exact line numbers."""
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
            src_lines[first_idx] = f"{indent}pass  # background stripped for transparent render{eol}"
            for extra_ln in range(start_ln + 1, end_ln + 1):
                extra_idx = extra_ln - 1
                if 0 <= extra_idx < len(src_lines):
                    extra_eol = "\n" if src_lines[extra_idx].endswith("\n") else ""
                    src_lines[extra_idx] = f"{indent}# (continued){extra_eol}"

    return "".join(src_lines)


def count_animation_steps(code: str, scene_class_name: str | None = None) -> int:
    """Count total self.play(...) and self.wait(...) calls in the submitted scene AST."""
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
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr in ("play", "wait"):
                count += 1
    return count


def parse_progress_from_log_line(
    line: str,
    current_progress: int,
    total_steps: int,
    output_format: OutputFormat = "mp4",
    lang: Lang = DEFAULT_LANG,
) -> tuple[int, str] | None:
    """Parse a single cleaned Manim log line into a (progress_pct, localized_stage) milestone."""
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
    if _TEX_WRITING_RE.search(line) or ("tex" in lower and ("compiling" in lower or "writing" in lower)):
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


def kill_process_tree(proc: subprocess.Popen[Any] | None) -> None:
    """Force-terminate a subprocess and all of its child processes (ffmpeg, pdflatex, etc.)."""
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


@dataclass
class RenderJob:
    """In-memory render job record with replayable event history for race-free SSE."""

    job_id: str
    code: str
    scene_class_name: str
    quality: RenderQuality
    content_hash: str
    disable_cache: bool
    is_preview: bool
    aspect_ratio: AspectRatio = "16:9"
    output_format: OutputFormat = "mp4"
    transparent: bool = False
    lang: Lang = DEFAULT_LANG
    status: RenderJobStatus = "queued"
    progress: int = 0
    stage: str = "Queued for render..."
    cache_hit: bool = False
    video_url: str | None = None
    duration_ms: int | None = None
    error: RenderError | None = None

    started_in_worker: bool = False
    finished: bool = False
    cancel_reason: str | None = None
    cancel_event: threading.Event = field(default_factory=threading.Event)
    events_lock: threading.Lock = field(default_factory=threading.Lock)
    proc_lock: threading.Lock = field(default_factory=threading.Lock)
    process: subprocess.Popen[str] | None = None
    events: list[tuple[str, dict[str, Any]]] = field(default_factory=list)
    subscribers: list[
        tuple[asyncio.AbstractEventLoop, asyncio.Queue[tuple[str, dict[str, Any]] | None]]
    ] = field(default_factory=list)

    def emit(self, event_type: str, payload: dict[str, Any]) -> bool:
        """Append event to replay history and broadcast to all connected SSE subscribers."""
        is_terminal = event_type in _TERMINAL_EVENTS
        with self.events_lock:
            if self.finished:
                return False
            self.events.append((event_type, payload))
            if is_terminal:
                self.finished = True
            subscribers_copy = list(self.subscribers)

        for loop, queue in subscribers_copy:
            try:
                loop.call_soon_threadsafe(queue.put_nowait, (event_type, payload))
                if is_terminal:
                    loop.call_soon_threadsafe(queue.put_nowait, None)
            except RuntimeError:
                pass
        return True

    def emit_status(self, status: RenderJobStatus, progress: int, stage: str) -> None:
        self.status = status
        self.progress = max(0, min(100, progress))
        self.stage = stage
        self.emit(
            "status",
            {
                "jobId": self.job_id,
                "status": self.status,
                "progress": self.progress,
                "stage": self.stage,
            },
        )

    def emit_log(self, line: str) -> None:
        self.emit("log", {"jobId": self.job_id, "line": line})

    def finish_done(self, video_url: str, duration_ms: int, cache_hit: bool = False) -> None:
        self.status = "cached" if cache_hit else "done"
        self.progress = 100
        self.stage = (
            tr(self.lang, "Loaded from cache", "命中缓存")
            if cache_hit
            else tr(self.lang, "Render complete", "渲染完成")
        )
        self.cache_hit = cache_hit
        self.video_url = video_url
        self.duration_ms = duration_ms
        self.emit(
            "done",
            {
                "jobId": self.job_id,
                "status": "done",
                "cacheHit": cache_hit,
                "contentHash": self.content_hash,
                "outputFormat": self.output_format,
                "transparent": self.transparent,
                "videoUrl": video_url,
                "durationMs": duration_ms,
            },
        )

    def finish_error(self, err: RenderError) -> None:
        self.status = "error"
        self.stage = err.title
        self.error = err
        self.emit(
            "error",
            {
                "jobId": self.job_id,
                "status": "error",
                "error": err.model_dump(),
            },
        )

    def finish_cancelled(self, reason: str) -> None:
        self.status = "cancelled"
        self.stage = tr(self.lang, "Render cancelled", "渲染已取消")
        self.cancel_reason = reason
        self.emit(
            "cancelled",
            {
                "jobId": self.job_id,
                "status": "cancelled",
                "reason": reason,
            },
        )

    def to_snapshot(self) -> RenderJobSnapshot:
        with self.events_lock:
            return RenderJobSnapshot(
                jobId=self.job_id,
                status=self.status,
                progress=self.progress,
                stage=self.stage,
                cacheHit=self.cache_hit,
                contentHash=self.content_hash,
                outputFormat=self.output_format,
                transparent=self.transparent,
                videoUrl=self.video_url,
                durationMs=self.duration_ms,
                error=self.error,
            )


class RenderManager:
    """Manages local Manim render execution, caching, cancellation, and SSE log streaming."""

    def __init__(
        self,
        work_dirs: WorkDirs | None = None,
        env_doctor: EnvDoctor | None = None,
        python_executable: str | None = None,
        popen_factory: Callable[..., subprocess.Popen[str]] | None = None,
        cache_max_files: int = CACHE_MAX_FILES,
        cache_max_bytes: int = CACHE_MAX_BYTES,
    ) -> None:
        self._work_dirs = work_dirs or ensure_work_dirs()
        self._env_doctor = env_doctor or EnvDoctor(work_dirs_provider=lambda: self._work_dirs)
        self._python_executable = python_executable or sys.executable
        self._popen_factory = popen_factory or subprocess.Popen
        self._cache_max_files = cache_max_files
        self._cache_max_bytes = cache_max_bytes

        self._jobs_lock = threading.Lock()
        self._jobs: OrderedDict[str, RenderJob] = OrderedDict()

        self._queue_lock = threading.Lock()
        self._active_preview: RenderJob | None = None
        self._pending_preview: RenderJob | None = None
        self._preview_worker_running = False

        self._export_queue: deque[RenderJob] = deque()
        self._active_export: RenderJob | None = None
        self._export_worker_running = False

        self._shutdown_requested = False

    @property
    def work_dirs(self) -> WorkDirs:
        return self._work_dirs

    def _remember_job(self, job: RenderJob) -> None:
        with self._jobs_lock:
            self._jobs[job.job_id] = job
            self._jobs.move_to_end(job.job_id)
            while len(self._jobs) > _MAX_RETAINED_JOBS:
                oldest_id, oldest_job = next(iter(self._jobs.items()))
                if not oldest_job.finished:
                    break
                self._jobs.pop(oldest_id, None)

    def get_job(self, job_id: str) -> RenderJob | None:
        with self._jobs_lock:
            return self._jobs.get(job_id)

    def get_snapshot(self, job_id: str) -> RenderJobSnapshot | None:
        job = self.get_job(job_id)
        return job.to_snapshot() if job else None

    def submit(self, req: RenderRequest, lang: Lang = DEFAULT_LANG) -> RenderSubmitResponse:
        """Submit a render request; returns immediately on L1 cache hit or enqueues async job."""
        t0 = time.perf_counter()
        profile = resolve_render_profile(
            quality=req.quality,
            aspect_ratio=req.aspectRatio,
            output_format=req.outputFormat,
            transparent=req.transparent,
        )
        manim_version = self._env_doctor.get_manim_version()
        job_id = uuid.uuid4().hex[:16]
        ext = profile.output_format

        bypass_token = f"bypass:{job_id}" if req.disableCache else ""
        content_hash = compute_content_hash(
            code=req.code,
            quality=req.quality,
            manim_version=manim_version,
            disable_cache_bypass=bypass_token,
            aspect_ratio=req.aspectRatio,
            output_format=req.outputFormat,
            transparent=req.transparent,
        )

        cached_file = self._work_dirs.cache_dir / f"{content_hash}.{ext}"
        if not req.disableCache and cached_file.is_file() and cached_file.stat().st_size > 0:
            try:
                os.utime(cached_file, None)
            except OSError:
                pass
            duration_ms = max(1, int((time.perf_counter() - t0) * 1000))
            video_url = f"/api/media/{content_hash}.{ext}"
            job = RenderJob(
                job_id=job_id,
                code=req.code,
                scene_class_name=req.sceneClassName,
                quality=req.quality,
                content_hash=content_hash,
                disable_cache=False,
                is_preview=profile.is_preview,
                aspect_ratio=req.aspectRatio,
                output_format=req.outputFormat,
                transparent=req.transparent,
                lang=lang,
            )
            job.finish_done(video_url=video_url, duration_ms=duration_ms, cache_hit=True)
            self._remember_job(job)
            return RenderSubmitResponse(
                jobId=job_id,
                status="cached",
                cacheHit=True,
                contentHash=content_hash,
                outputFormat=req.outputFormat,
                transparent=req.transparent,
                videoUrl=video_url,
                durationMs=duration_ms,
            )

        job = RenderJob(
            job_id=job_id,
            code=req.code,
            scene_class_name=req.sceneClassName,
            quality=req.quality,
            content_hash=content_hash,
            disable_cache=req.disableCache,
            is_preview=profile.is_preview,
            aspect_ratio=req.aspectRatio,
            output_format=req.outputFormat,
            transparent=req.transparent,
            lang=lang,
        )
        job.emit_status(
            "queued",
            0,
            tr(lang, "Job queued, preparing Manim...", "任务已提交，准备启动 Manim..."),
        )
        self._remember_job(job)

        if profile.is_preview:
            self._enqueue_preview(job)
        else:
            self._enqueue_export(job)

        return RenderSubmitResponse(
            jobId=job_id,
            status="queued",
            cacheHit=False,
            contentHash=content_hash,
            outputFormat=req.outputFormat,
            transparent=req.transparent,
            videoUrl=None,
            durationMs=None,
        )

    def _enqueue_preview(self, job: RenderJob) -> None:
        superseded_pending: RenderJob | None = None
        superseded_active: RenderJob | None = None
        start_worker = False

        with self._queue_lock:
            if self._pending_preview is not None:
                superseded_pending = self._pending_preview
            self._pending_preview = job
            if self._active_preview is not None:
                superseded_active = self._active_preview
            if not self._preview_worker_running:
                self._preview_worker_running = True
                start_worker = True

        if superseded_pending is not None:
            self._cancel_job_internal(superseded_pending, reason="superseded")
        if superseded_active is not None:
            self._cancel_job_internal(superseded_active, reason="superseded")

        if start_worker:
            worker = threading.Thread(
                target=self._preview_worker_loop,
                name="manim-preview-worker",
                daemon=True,
            )
            worker.start()

    def _enqueue_export(self, job: RenderJob) -> None:
        start_worker = False
        with self._queue_lock:
            self._export_queue.append(job)
            if not self._export_worker_running:
                self._export_worker_running = True
                start_worker = True

        if start_worker:
            worker = threading.Thread(
                target=self._export_worker_loop,
                name="manim-export-worker",
                daemon=True,
            )
            worker.start()

    def cancel(self, job_id: str, reason: str = "user_cancelled") -> CancelRenderResponse | None:
        """Cancel a queued or running render job and terminate its process tree."""
        job = self.get_job(job_id)
        if job is None:
            return None
        was_cancelled = self._cancel_job_internal(job, reason=reason)
        return CancelRenderResponse(
            jobId=job_id,
            cancelled=was_cancelled,
            status=job.status,
        )

    def _cancel_job_internal(self, job: RenderJob, reason: str) -> bool:
        if job.finished:
            return False

        job.cancel_reason = reason
        job.cancel_event.set()

        emit_now = False
        with self._queue_lock:
            if self._pending_preview is job:
                self._pending_preview = None
                emit_now = True
            elif job in self._export_queue:
                try:
                    self._export_queue.remove(job)
                    emit_now = True
                except ValueError:
                    pass
            elif not job.started_in_worker:
                emit_now = True

        proc: subprocess.Popen[str] | None = None
        with job.proc_lock:
            proc = job.process

        if proc is not None:
            kill_process_tree(proc)

        if emit_now:
            job.finish_cancelled(reason)
        return True

    def shutdown(self) -> None:
        """Cancel all queued/active render jobs and kill all child process trees cleanly."""
        jobs_to_cancel: list[RenderJob] = []
        with self._queue_lock:
            self._shutdown_requested = True
            if self._pending_preview is not None:
                jobs_to_cancel.append(self._pending_preview)
                self._pending_preview = None
            if self._active_preview is not None:
                jobs_to_cancel.append(self._active_preview)
            while self._export_queue:
                jobs_to_cancel.append(self._export_queue.popleft())
            if self._active_export is not None:
                jobs_to_cancel.append(self._active_export)

        for job in jobs_to_cancel:
            self._cancel_job_internal(job, reason="shutdown")

    def _preview_worker_loop(self) -> None:
        while True:
            with self._queue_lock:
                if self._shutdown_requested:
                    self._active_preview = None
                    self._preview_worker_running = False
                    return
                next_job = self._pending_preview
                self._pending_preview = None
                if next_job is None:
                    self._active_preview = None
                    self._preview_worker_running = False
                    return
                if next_job.cancel_event.is_set():
                    if not next_job.finished:
                        next_job.finish_cancelled(next_job.cancel_reason or "superseded")
                    continue
                next_job.started_in_worker = True
                self._active_preview = next_job

            try:
                self._execute_job(next_job)
            finally:
                with self._queue_lock:
                    if self._active_preview is next_job:
                        self._active_preview = None

    def _export_worker_loop(self) -> None:
        while True:
            with self._queue_lock:
                if self._shutdown_requested:
                    self._active_export = None
                    self._export_worker_running = False
                    return
                if not self._export_queue:
                    self._active_export = None
                    self._export_worker_running = False
                    return
                next_job = self._export_queue.popleft()
                if next_job.cancel_event.is_set():
                    if not next_job.finished:
                        next_job.finish_cancelled(next_job.cancel_reason or "user_cancelled")
                    continue
                next_job.started_in_worker = True
                self._active_export = next_job

            try:
                self._execute_job(next_job)
            finally:
                with self._queue_lock:
                    if self._active_export is next_job:
                        self._active_export = None

    def _build_manim_command(
        self,
        scene_file: Path,
        scene_class_name: str,
        profile: RenderProfile,
        out_name: str,
        disable_cache: bool,
        config_file: Path | None = None,
        manim_version: str = "",
    ) -> list[str]:
        cmd = [
            self._python_executable,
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
                str(self._work_dirs.media_dir),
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

    def _find_rendered_media(
        self, out_name: str, ext: OutputFormat, start_wall_time: float
    ) -> Path | None:
        search_root = (
            self._work_dirs.media_dir / "images"
            if ext == "png"
            else self._work_dirs.media_dir / "videos"
        )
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

    def _atomic_publish(
        self, source_file: Path, content_hash: str, job_id: str, ext: OutputFormat = "mp4"
    ) -> Path:
        self._work_dirs.cache_dir.mkdir(parents=True, exist_ok=True)
        tmp_path = self._work_dirs.cache_dir / f".tmp_{job_id}.{ext}"
        final_path = self._work_dirs.cache_dir / f"{content_hash}.{ext}"

        try:
            shutil.copyfile(source_file, tmp_path)
            os.replace(tmp_path, final_path)
        finally:
            if tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass

        self._prune_cache()
        return final_path

    def _prune_cache(self) -> None:
        """Keep at most cache_max_files and cache_max_bytes in cache_dir using LRU (mtime)."""
        media_files: list[tuple[float, int, Path]] = []
        try:
            for item in self._work_dirs.cache_dir.iterdir():
                if (
                    not item.is_file()
                    or item.suffix.lower() not in _CACHED_SUFFIXES
                    or item.name.startswith(".tmp_")
                ):
                    continue
                try:
                    st = item.stat()
                    media_files.append((st.st_mtime, st.st_size, item))
                except OSError:
                    continue
        except OSError:
            return

        media_files.sort(key=lambda entry: entry[0], reverse=True)

        kept_count = 0
        kept_bytes = 0
        for _, size, path in media_files:
            if kept_count < self._cache_max_files and (
                kept_count == 0 or kept_bytes + size <= self._cache_max_bytes
            ):
                kept_count += 1
                kept_bytes += size
            else:
                try:
                    path.unlink()
                except OSError:
                    pass

    def _execute_job(self, job: RenderJob) -> None:
        start_perf = time.perf_counter()
        start_wall = time.time()
        lang = job.lang
        profile = resolve_render_profile(
            quality=job.quality,
            aspect_ratio=job.aspect_ratio,
            output_format=job.output_format,
            transparent=job.transparent,
        )
        ext = profile.output_format

        if job.cancel_event.is_set():
            job.finish_cancelled(job.cancel_reason or "cancelled")
            return

        job_dir = self._work_dirs.jobs_dir / job.job_id
        scene_file = job_dir / "scene.py"
        out_name = f"out_{job.job_id}.{ext}"

        job_dir.mkdir(parents=True, exist_ok=True)
        code_to_write = (
            strip_background_color_assignments(job.code) if profile.transparent else job.code
        )
        scene_file.write_text(code_to_write, encoding="utf-8", newline="\n")

        config_file: Path | None = None
        if profile.aspect_ratio != "16:9":
            config_file = job_dir / "manim.cfg"
            config_file.write_text(
                f"[CLI]\nframe_width = {profile.frame_width}\nframe_height = {profile.frame_height}\n",
                encoding="utf-8",
                newline="\n",
            )

        total_steps = count_animation_steps(job.code, job.scene_class_name)
        manim_version = self._env_doctor.get_manim_version()

        cmd = self._build_manim_command(
            scene_file=scene_file,
            scene_class_name=job.scene_class_name,
            profile=profile,
            out_name=out_name,
            disable_cache=job.disable_cache,
            config_file=config_file,
            manim_version=manim_version,
        )
        env = build_subprocess_env()
        job.emit_status(
            "running",
            5,
            tr(lang, "Starting Manim render engine...", "正在启动 Manim 渲染引擎..."),
        )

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

        timed_out = threading.Event()
        timer: threading.Timer | None = None
        proc: subprocess.Popen[str] | None = None
        log_lines: list[str] = []

        try:
            proc = self._popen_factory(cmd, **popen_kwargs)
            with job.proc_lock:
                job.process = proc

            if job.cancel_event.is_set():
                kill_process_tree(proc)
                job.finish_cancelled(job.cancel_reason or "cancelled")
                return

            def _on_timeout() -> None:
                timed_out.set()
                kill_process_tree(proc)

            timer = threading.Timer(profile.timeout_seconds, _on_timeout)
            timer.daemon = True
            timer.start()

            current_progress = 10
            current_stage = tr(
                lang, "Parsing scene and preparing render...", "正在解析场景并准备渲染..."
            )
            job.emit_status("running", current_progress, current_stage)

            if proc.stdout is not None:
                for raw_line in proc.stdout:
                    cleaned = strip_ansi(raw_line).rstrip("\r\n")
                    if not cleaned:
                        continue
                    log_lines.append(cleaned)
                    job.emit_log(cleaned)

                    milestone = parse_progress_from_log_line(
                        cleaned,
                        current_progress=current_progress,
                        total_steps=total_steps,
                        output_format=ext,
                        lang=lang,
                    )
                    if milestone is not None:
                        next_prog, next_stage = milestone
                        if next_prog > current_progress or next_stage != current_stage:
                            current_progress = next_prog
                            current_stage = next_stage
                            job.emit_status("running", current_progress, current_stage)

            returncode = proc.wait()

            if job.cancel_event.is_set():
                job.finish_cancelled(job.cancel_reason or "cancelled")
                return

            combined_log = "\n".join(log_lines)
            if timed_out.is_set():
                err = parse_render_error(
                    combined_log,
                    scene_file_name="scene.py",
                    return_code=returncode,
                    timed_out=True,
                    lang=lang,
                )
                job.finish_error(err)
                return

            if returncode != 0:
                err = parse_render_error(
                    combined_log,
                    scene_file_name="scene.py",
                    return_code=returncode,
                    lang=lang,
                )
                job.finish_error(err)
                return

            rendered_media = self._find_rendered_media(
                out_name=out_name, ext=ext, start_wall_time=start_wall
            )
            if rendered_media is None:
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
                err = RenderError(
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
                job.finish_error(err)
                return

            publish_stage = {
                "gif": tr(lang, "Publishing GIF animation...", "正在发布 GIF 动图..."),
                "webm": tr(lang, "Publishing WebM video...", "正在发布 WebM 视频..."),
                "png": tr(lang, "Publishing still frame PNG...", "正在发布静帧 PNG..."),
                "mp4": tr(lang, "Publishing rendered video...", "正在发布渲染视频..."),
            }[ext]
            job.emit_status("running", 98, publish_stage)
            self._atomic_publish(rendered_media, job.content_hash, job.job_id, ext=ext)

            try:
                rendered_media.unlink()
            except OSError:
                pass

            duration_ms = max(1, int((time.perf_counter() - start_perf) * 1000))
            video_url = f"/api/media/{job.content_hash}.{ext}"
            job.finish_done(video_url=video_url, duration_ms=duration_ms, cache_hit=False)

        except Exception as exc:
            if job.cancel_event.is_set():
                job.finish_cancelled(job.cancel_reason or "cancelled")
            else:
                combined_log = "\n".join(log_lines)
                err = parse_render_error(
                    f"{combined_log}\n{type(exc).__name__}: {exc}".strip(),
                    scene_file_name="scene.py",
                    lang=lang,
                )
                job.finish_error(err)
        finally:
            if timer is not None:
                timer.cancel()
            with job.proc_lock:
                job.process = None
            if proc is not None and proc.stdout is not None:
                try:
                    proc.stdout.close()
                except OSError:
                    pass
            shutil.rmtree(job_dir, ignore_errors=True)

    async def stream_events(self, job_id: str) -> AsyncIterator[str]:
        """Yield SSE-formatted chunks for a job, replaying past events cleanly with zero races."""
        job = self.get_job(job_id)
        if job is None:
            return

        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[tuple[str, dict[str, Any]] | None] = asyncio.Queue()

        with job.events_lock:
            backlog = list(job.events)
            already_finished = job.finished
            if not already_finished:
                job.subscribers.append((loop, queue))

        try:
            for event_type, payload in backlog:
                yield _format_sse(event_type, payload)

            if already_finished:
                return

            while True:
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
                    continue

                if item is None:
                    break

                event_type, payload = item
                yield _format_sse(event_type, payload)
                if event_type in _TERMINAL_EVENTS:
                    break
        finally:
            with job.events_lock:
                try:
                    job.subscribers.remove((loop, queue))
                except ValueError:
                    pass


def _format_sse(event_type: str, payload: dict[str, Any]) -> str:
    data_str = json.dumps(payload, ensure_ascii=False)
    return f"event: {event_type}\ndata: {data_str}\n\n"
