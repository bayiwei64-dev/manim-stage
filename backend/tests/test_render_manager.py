"""Tests for RenderManager: L1 cache, single-flight cancel, SSE replay, PNG -s, WebM -t, and LRU."""

from __future__ import annotations

import asyncio
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from app.config import ensure_work_dirs
from app.i18n import DEFAULT_LANG, Lang
from app.models.env import EnvCheckResponse, EnvToolsMap, ToolCheckResult
from app.models.render import RenderRequest
from app.services.env_doctor import EnvDoctor
from app.services.render_manager import (
    RenderManager,
    compute_content_hash,
    count_animation_steps,
    parse_progress_from_log_line,
    strip_background_color_assignments,
)


class _StubEnvDoctor(EnvDoctor):
    def __init__(self, work_dirs, manim_version: str = "0.22.1") -> None:
        super().__init__(work_dirs_provider=lambda: work_dirs)
        self._manim_version = manim_version

    def check(self, refresh: bool = False, lang: Lang = DEFAULT_LANG) -> EnvCheckResponse:
        dirs = self._work_dirs_provider()
        return EnvCheckResponse(
            readyForBasic=True,
            readyForLatex=True,
            workDir=str(dirs.root),
            workDirAsciiOk=dirs.ascii_ok,
            platform="Windows",
            tools=EnvToolsMap(
                python=ToolCheckResult(name="Python", status="ok", version="3.12.16", detail="ok"),
                manim=ToolCheckResult(
                    name="Manim CE", status="ok", version=self._manim_version, detail="ok"
                ),
                ffmpeg=ToolCheckResult(
                    name="FFmpeg", status="ok", version="7.1", path="ffmpeg", detail="ok"
                ),
                latex=ToolCheckResult(name="LaTeX (pdflatex)", status="ok", detail="ok"),
                dvisvgm=ToolCheckResult(name="dvisvgm", status="ok", detail="ok"),
                miktexAutoInstall=ToolCheckResult(
                    name="MiKTeX Auto-Install" if lang == "en" else "MiKTeX 自动装包",
                    status="ok",
                    detail="ok",
                ),
            ),
        )


def _collect_sse_events(manager: RenderManager, job_id: str) -> list[tuple[str, dict]]:
    async def _consume() -> list[tuple[str, dict]]:
        collected: list[tuple[str, dict]] = []
        async for chunk in manager.stream_events(job_id):
            if chunk.startswith(":"):
                continue
            evt_name = ""
            evt_data = ""
            for line in chunk.splitlines():
                if line.startswith("event: "):
                    evt_name = line[len("event: ") :].strip()
                elif line.startswith("data: "):
                    evt_data = line[len("data: ") :].strip()
            if evt_name and evt_data:
                collected.append((evt_name, json.loads(evt_data)))
        return collected

    return asyncio.run(_consume())


def _make_fake_manim_popen(sleep_seconds: float = 0.0, fail: bool = False):
    """Return a Popen factory running a tiny Python script that mimics Manim CLI output."""
    recorded_commands: list[list[str]] = []

    def _popen(cmd: list[str], **kwargs) -> subprocess.Popen[str]:
        recorded_commands.append(list(cmd))
        media_dir = cmd[cmd.index("--media_dir") + 1]
        out_name = cmd[cmd.index("--output_file") + 1]
        fmt = cmd[cmd.index("--format") + 1]
        if fail:
            script = (
                "import sys\n"
                "print('Traceback (most recent call last):', flush=True)\n"
                "print('  File \"scene.py\", line 11, in construct', flush=True)\n"
                "print('NameError: name \\'bad_obj\\' is not defined', flush=True)\n"
                "sys.exit(1)\n"
            )
        else:
            payload_map = {
                "mp4": b"\x00\x00\x00\x18ftypmp42FAKE_MP4",
                "gif": b"GIF89aFAKE_GIF",
                "webm": b"\x1a\x45\xdf\xa3FAKE_WEBM",
                "png": b"\x89PNG\r\n\x1a\nFAKE_PNG",
            }
            sub_dir = "images/scene" if fmt == "png" else "videos/scene/480p15"
            payload = payload_map[fmt]
            script = (
                "import pathlib, time\n"
                "print('Manim Community v0.22.1', flush=True)\n"
                "print('Animation 0 : Create(Circle)', flush=True)\n"
                f"time.sleep({sleep_seconds})\n"
                f"out_dir = pathlib.Path({media_dir!r}) / {sub_dir!r}\n"
                "out_dir.mkdir(parents=True, exist_ok=True)\n"
                f"target = out_dir / {out_name!r}\n"
                f"target.write_bytes({payload!r})\n"
                "print('Combining to Movie file.', flush=True)\n"
                "print(f'File ready at {target}', flush=True)\n"
            )
        return subprocess.Popen([sys.executable, "-c", script], **kwargs)

    return _popen, recorded_commands


def test_strip_background_color_preserves_line_numbers() -> None:
    code = (
        "from manim import *\n\n"
        "class Demo(Scene):\n"
        "    def construct(self):\n"
        '        self.camera.background_color = "#0F172A"\n'
        "        c = Circle()\n"
        "        self.play(Create(c))\n"
    )
    stripped = strip_background_color_assignments(code)
    assert "background_color" not in stripped
    assert len(stripped.splitlines()) == len(code.splitlines())
    assert stripped.splitlines()[5] == "        c = Circle()"
    assert stripped.splitlines()[6] == "        self.play(Create(c))"


def test_render_manager_full_cycle_and_l1_cache_hit(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work")
    popen_fn, recorded = _make_fake_manim_popen(sleep_seconds=0.05)
    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs),
        popen_factory=popen_fn,
    )

    req = RenderRequest(
        code="from manim import *\nclass Demo(Scene):\n    def construct(self):\n        self.wait(1)\n",
        sceneClassName="Demo",
        quality="preview",
    )

    first = manager.submit(req)
    assert first.status == "queued"
    assert first.cacheHit is False

    events = _collect_sse_events(manager, first.jobId)
    event_names = [name for name, _ in events]
    assert "status" in event_names
    assert "log" in event_names
    assert event_names[-1] == "done"

    done_payload = events[-1][1]
    assert done_payload["videoUrl"] == f"/api/media/{first.contentHash}.mp4"
    assert (dirs.cache_dir / f"{first.contentHash}.mp4").is_file()
    assert len(recorded) == 1
    assert "--disable_caching" not in recorded[0]

    replayed = _collect_sse_events(manager, first.jobId)
    assert replayed[-1][0] == "done"
    assert replayed[-1][1]["videoUrl"] == done_payload["videoUrl"]

    second = manager.submit(req)
    assert second.status == "cached"
    assert second.cacheHit is True
    assert second.contentHash == first.contentHash
    assert second.videoUrl == done_payload["videoUrl"]
    assert len(recorded) == 1

    cached_events = _collect_sse_events(manager, second.jobId)
    assert cached_events[-1][0] == "done"
    assert cached_events[-1][1]["cacheHit"] is True

    forced = manager.submit(req.model_copy(update={"disableCache": True}))
    assert forced.status == "queued"
    assert forced.cacheHit is False
    assert forced.contentHash != first.contentHash
    forced_events = _collect_sse_events(manager, forced.jobId)
    assert forced_events[-1][0] == "done"
    assert len(recorded) == 2
    assert "--disable_caching" in recorded[1]

    manager.shutdown()


def test_render_manager_single_flight_cancels_superseded_preview(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_sf")
    popen_fn, _ = _make_fake_manim_popen(sleep_seconds=5.0)
    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs),
        popen_factory=popen_fn,
    )

    first = manager.submit(
        RenderRequest(code="class A(Scene): pass\n", sceneClassName="A", quality="draft")
    )
    time.sleep(0.2)

    fast_popen, _ = _make_fake_manim_popen(sleep_seconds=0.05)
    manager._popen_factory = fast_popen

    second = manager.submit(
        RenderRequest(code="class B(Scene): pass\n", sceneClassName="B", quality="draft")
    )

    first_events = _collect_sse_events(manager, first.jobId)
    second_events = _collect_sse_events(manager, second.jobId)

    assert first_events[-1][0] == "cancelled"
    assert first_events[-1][1]["reason"] == "superseded"
    assert second_events[-1][0] == "done"

    manager.shutdown()


def test_render_manager_explicit_cancel_and_error_handling(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_cancel")
    slow_popen, _ = _make_fake_manim_popen(sleep_seconds=6.0)
    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs),
        popen_factory=slow_popen,
    )

    job_res = manager.submit(
        RenderRequest(code="class Slow(Scene): pass\n", sceneClassName="Slow", quality="preview")
    )
    time.sleep(0.2)
    cancel_res = manager.cancel(job_res.jobId)
    assert cancel_res is not None
    assert cancel_res.cancelled is True

    events = _collect_sse_events(manager, job_res.jobId)
    assert events[-1][0] == "cancelled"

    fail_popen, _ = _make_fake_manim_popen(fail=True)
    manager._popen_factory = fail_popen
    bad_res = manager.submit(
        RenderRequest(code="class Bad(Scene): pass\n", sceneClassName="Bad", quality="preview")
    )
    bad_events = _collect_sse_events(manager, bad_res.jobId)
    assert bad_events[-1][0] == "error"
    err_obj = bad_events[-1][1]["error"]
    assert err_obj["category"] == "runtime"
    assert err_obj["lineNumber"] == 11

    manager.shutdown()


def test_render_manager_preview_does_not_cancel_hd_export(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_hd")
    popen_fn, _ = _make_fake_manim_popen(sleep_seconds=0.4)
    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs),
        popen_factory=popen_fn,
    )

    hd_job = manager.submit(
        RenderRequest(code="class HD(Scene): pass\n", sceneClassName="HD", quality="hd1080")
    )
    time.sleep(0.1)
    preview_job = manager.submit(
        RenderRequest(code="class Prev(Scene): pass\n", sceneClassName="Prev", quality="draft")
    )

    hd_events = _collect_sse_events(manager, hd_job.jobId)
    preview_events = _collect_sse_events(manager, preview_job.jobId)

    assert hd_events[-1][0] == "done"
    assert preview_events[-1][0] == "done"
    manager.shutdown()


def test_lru_cache_pruning(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_lru")
    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs),
        cache_max_files=3,
        cache_max_bytes=1024 * 1024,
    )

    hashes = [compute_content_hash(f"scene_{i}", "preview", "0.22.1") for i in range(5)]
    now = time.time()
    for idx, h in enumerate(hashes):
        f = dirs.cache_dir / f"{h}.mp4"
        f.write_bytes(b"0" * 100)
        os.utime(f, (now - (10 - idx), now - (10 - idx)))

    manager._prune_cache()
    remaining = sorted(p.stem for p in dirs.cache_dir.glob("*.mp4"))
    assert len(remaining) == 3
    assert set(remaining) == set(hashes[2:])


def test_progress_parser_bilingual_and_step_counting() -> None:
    code = (
        "from manim import *\n"
        "class MultiStep(Scene):\n"
        "    def construct(self):\n"
        "        self.play(Create(Circle()))\n"
        "        self.wait(0.5)\n"
        "        self.play(FadeOut(Circle()))\n"
        "        self.wait(1.0)\n"
    )
    assert count_animation_steps(code, "MultiStep") == 4

    # English default
    assert parse_progress_from_log_line(
        "INFO Writing \\sin(x) to C:\\work\\media\\Tex\\abc.tex", 10, 4, "mp4", lang="en"
    ) == (16, "Typesetting LaTeX math formulas...")

    a0_en = parse_progress_from_log_line(
        "INFO Animation 0 : Partial movie file written", 16, 4, "mp4", lang="en"
    )
    assert a0_en is not None and a0_en[1] == "Rendering animation 1/4..."

    # Chinese zh
    a0_zh = parse_progress_from_log_line(
        "INFO Animation 0 : Partial movie file written", 16, 4, "mp4", lang="zh"
    )
    assert a0_zh is not None and a0_zh[1] == "正在渲染第 1/4 段动画..."

    assert parse_progress_from_log_line(
        "INFO Combining to Movie file.", 88, 4, "gif", lang="zh"
    ) == (94, "正在生成 GIF 动图...")
    assert parse_progress_from_log_line(
        "INFO Combining to Movie file.", 88, 4, "webm", lang="en"
    ) == (94, "Encoding transparent WebM video...")


def test_render_manager_png_still_and_transparent_webm_flags(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_png_webm")
    popen_fn, recorded = _make_fake_manim_popen(sleep_seconds=0.02)
    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs, manim_version="0.22.1"),
        popen_factory=popen_fn,
    )

    h_opaque = compute_content_hash("x", "draft", "0.22.1", output_format="webm", transparent=False)
    h_alpha = compute_content_hash("x", "draft", "0.22.1", output_format="webm", transparent=True)
    assert h_opaque != h_alpha

    # 1) Still PNG (-s) discovered from images/
    png_req = RenderRequest(
        code="from manim import *\nclass Still(Scene):\n    def construct(self):\n        self.play(Create(Circle()))\n",
        sceneClassName="Still",
        quality="draft",
        outputFormat="png",
        transparent=True,
    )
    png_res = manager.submit(png_req)
    png_events = _collect_sse_events(manager, png_res.jobId)
    assert png_events[-1][0] == "done"
    assert png_events[-1][1]["videoUrl"] == f"/api/media/{png_res.contentHash}.png"
    assert png_events[-1][1]["transparent"] is True
    assert "-s" in recorded[0]
    assert "-t" in recorded[0]
    assert recorded[0][recorded[0].index("--format") + 1] == "png"

    # 2) Transparent WebM passes -t and --encoder-option flags on Manim >= 0.22
    webm_req = RenderRequest(
        code=(
            "from manim import *\n"
            "class AlphaWebm(Scene):\n"
            "    def construct(self):\n"
            '        self.camera.background_color = "#0F172A"\n'
            "        self.play(Create(Circle()))\n"
        ),
        sceneClassName="AlphaWebm",
        quality="draft",
        aspectRatio="9:16",
        outputFormat="webm",
        transparent=True,
    )
    webm_res = manager.submit(webm_req)
    webm_events = _collect_sse_events(manager, webm_res.jobId)
    assert webm_events[-1][0] == "done"
    assert webm_events[-1][1]["videoUrl"] == f"/api/media/{webm_res.contentHash}.webm"
    webm_cmd = recorded[1]
    assert "-c" in webm_cmd
    assert "-t" in webm_cmd
    assert "--encoder-option" in webm_cmd
    assert "deadline=good" in webm_cmd
    assert "cpu-used=4" in webm_cmd
    assert "row-mt=1" in webm_cmd

    manager.shutdown()


def test_render_manager_auto_recovers_from_partial_cache_corruption(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_heal")
    corrupt_partial = (
        dirs.media_dir / "videos" / "scene" / "480p15" / "partial_movie_files" / "Demo" / "bad.mp4"
    )
    corrupt_partial.parent.mkdir(parents=True, exist_ok=True)
    corrupt_partial.write_bytes(b"TRUNCATED")

    recorded: list[list[str]] = []

    def _flaky_popen(cmd: list[str], **kwargs) -> subprocess.Popen[str]:
        recorded.append(list(cmd))
        attempt = len(recorded)
        media_dir = cmd[cmd.index("--media_dir") + 1]
        out_name = cmd[cmd.index("--output_file") + 1]
        if attempt == 1:
            script = (
                "import sys\n"
                "print('av.error.InvalidDataError: [Errno 1094995529] Invalid data found when processing input: partial_movie_files/bad.mp4', flush=True)\n"
                "sys.exit(1)\n"
            )
        else:
            script = (
                "import pathlib\n"
                f"out_dir = pathlib.Path({media_dir!r}) / 'videos/scene/480p15'\n"
                "out_dir.mkdir(parents=True, exist_ok=True)\n"
                f"target = out_dir / {out_name!r}\n"
                "target.write_bytes(b'\\x00\\x00\\x00\\x18ftypmp42RECOVERED')\n"
                "print('Combining to Movie file.', flush=True)\n"
            )
        return subprocess.Popen([sys.executable, "-c", script], **kwargs)

    manager = RenderManager(
        work_dirs=dirs,
        env_doctor=_StubEnvDoctor(dirs),
        popen_factory=_flaky_popen,
    )
    req = RenderRequest(
        code="from manim import *\nclass Demo(Scene):\n    def construct(self):\n        self.wait(1)\n",
        sceneClassName="Demo",
        quality="preview",
    )
    res = manager.submit(req)
    events = _collect_sse_events(manager, res.jobId)

    assert len(recorded) == 2
    assert "--disable_caching" not in recorded[0]
    assert "--disable_caching" in recorded[1]
    assert not corrupt_partial.exists()
    assert events[-1][0] == "done"

    # Persistent corruption must fail cleanly after 2 attempts (no infinite retry loop)
    always_bad_cmds: list[list[str]] = []

    def _always_corrupt_popen(cmd: list[str], **kwargs) -> subprocess.Popen[str]:
        always_bad_cmds.append(list(cmd))
        script = (
            "import sys\n"
            "print('av.error.InvalidDataError: Invalid data found when processing input', flush=True)\n"
            "sys.exit(1)\n"
        )
        return subprocess.Popen([sys.executable, "-c", script], **kwargs)

    manager._popen_factory = _always_corrupt_popen
    bad_res = manager.submit(
        RenderRequest(code="class StillBad(Scene): pass\n", sceneClassName="StillBad")
    )
    bad_events = _collect_sse_events(manager, bad_res.jobId)
    assert len(always_bad_cmds) == 2
    assert bad_events[-1][0] == "error"
    assert bad_events[-1][1]["error"]["category"] == "runtime"

    manager.shutdown()


def test_remux_mp4_faststart_invokes_ffmpeg_and_falls_back_safely(
    monkeypatch, tmp_path: Path
) -> None:
    from app.services import render_process

    src_mp4 = tmp_path / "out_job1.mp4"
    src_mp4.write_bytes(b"ORIGINAL_MP4")
    captured_cmd: list[str] = []

    def _ok_run(cmd: list[str], **_kwargs) -> subprocess.CompletedProcess[str]:
        captured_cmd.extend(cmd)
        Path(cmd[-1]).write_bytes(b"FASTSTART_MP4")
        return subprocess.CompletedProcess(cmd, returncode=0)

    monkeypatch.setattr(render_process.shutil, "which", lambda *_a, **_kw: "ffmpeg")
    monkeypatch.setattr(render_process.subprocess, "run", _ok_run)

    remuxed = render_process.remux_mp4_faststart(src_mp4, {"PATH": "/usr/bin"})
    assert remuxed != src_mp4
    assert remuxed.read_bytes() == b"FASTSTART_MP4"
    assert captured_cmd[:7] == ["ffmpeg", "-y", "-i", str(src_mp4), "-c", "copy", "-movflags"]
    assert "+faststart" in captured_cmd
    remuxed.unlink()

    # Non-zero exit code falls back safely and cleans up partial output
    def _fail_run(cmd: list[str], **_kwargs) -> subprocess.CompletedProcess[str]:
        Path(cmd[-1]).write_bytes(b"PARTIAL")
        return subprocess.CompletedProcess(cmd, returncode=1)

    monkeypatch.setattr(render_process.subprocess, "run", _fail_run)
    fallback_rc = render_process.remux_mp4_faststart(src_mp4, {"PATH": "/usr/bin"})
    assert fallback_rc == src_mp4
    assert not src_mp4.with_name("out_job1_faststart.mp4").exists()

    # Timeout falls back safely
    def _timeout_run(cmd: list[str], **_kwargs) -> subprocess.CompletedProcess[str]:
        raise subprocess.TimeoutExpired(cmd=cmd, timeout=15.0)

    monkeypatch.setattr(render_process.subprocess, "run", _timeout_run)
    assert render_process.remux_mp4_faststart(src_mp4, {"PATH": "/usr/bin"}) == src_mp4

    # Missing ffmpeg falls back immediately
    monkeypatch.setattr(render_process.shutil, "which", lambda *_a, **_kw: None)
    assert render_process.remux_mp4_faststart(src_mp4, {"PATH": ""}) == src_mp4
