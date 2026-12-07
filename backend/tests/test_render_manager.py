"""Tests for RenderManager: L1 cache, single-flight cancellation, SSE replay, and LRU pruning."""

from __future__ import annotations

import asyncio
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from app.config import ensure_work_dirs
from app.models.env import EnvCheckResponse, EnvToolsMap, ToolCheckResult
from app.models.render import RenderRequest
from app.services.env_doctor import EnvDoctor
from app.services.render_manager import RenderManager, compute_content_hash


class _StubEnvDoctor(EnvDoctor):
    def __init__(self, work_dirs, manim_version: str = "0.19.0") -> None:
        super().__init__(work_dirs_provider=lambda: work_dirs)
        self._manim_version = manim_version

    def check(self, refresh: bool = False) -> EnvCheckResponse:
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
                miktexAutoInstall=ToolCheckResult(name="MiKTeX 自动装包", status="ok", detail="ok"),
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
        if fail:
            script = (
                "import sys\n"
                "print('Traceback (most recent call last):', flush=True)\n"
                "print('  File \"scene.py\", line 11, in construct', flush=True)\n"
                "print('NameError: name \\'bad_obj\\' is not defined', flush=True)\n"
                "sys.exit(1)\n"
            )
        else:
            script = (
                "import pathlib, time\n"
                "print('Manim Community v0.19.0', flush=True)\n"
                "print('Animation 0 : Create(Circle)', flush=True)\n"
                f"time.sleep({sleep_seconds})\n"
                f"out_dir = pathlib.Path({media_dir!r}) / 'videos' / 'scene' / '480p15'\n"
                "out_dir.mkdir(parents=True, exist_ok=True)\n"
                f"target = out_dir / {out_name!r}\n"
                "target.write_bytes(b'\\x00\\x00\\x00\\x18ftypmp42FAKE_MP4_PAYLOAD')\n"
                "print('Combining to Movie file.', flush=True)\n"
                "print(f'File ready at {target}', flush=True)\n"
            )
        return subprocess.Popen([sys.executable, "-c", script], **kwargs)

    return _popen, recorded_commands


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

    # Late SSE subscriber MUST still receive full replay & terminal done event
    replayed = _collect_sse_events(manager, first.jobId)
    assert replayed[-1][0] == "done"
    assert replayed[-1][1]["videoUrl"] == done_payload["videoUrl"]

    # Second identical request hits L1 cache immediately without spawning subprocess
    second = manager.submit(req)
    assert second.status == "cached"
    assert second.cacheHit is True
    assert second.contentHash == first.contentHash
    assert second.videoUrl == done_payload["videoUrl"]
    assert len(recorded) == 1

    # Even cached job supports SSE stream replay cleanly
    cached_events = _collect_sse_events(manager, second.jobId)
    assert cached_events[-1][0] == "done"
    assert cached_events[-1][1]["cacheHit"] is True

    # disableCache=True bypasses L1 cache and passes --disable_caching to Manim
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
    time.sleep(0.2)  # let first job start running

    # Swap to a fast popen for second job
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

    # Now test failing process emits structured error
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

    hashes = [compute_content_hash(f"scene_{i}", "preview", "0.19.0") for i in range(5)]
    now = time.time()
    for idx, h in enumerate(hashes):
        f = dirs.cache_dir / f"{h}.mp4"
        f.write_bytes(b"0" * 100)
        os.utime(f, (now - (10 - idx), now - (10 - idx)))

    manager._prune_cache()
    remaining = sorted(p.stem for p in dirs.cache_dir.glob("*.mp4"))
    assert len(remaining) == 3
    assert set(remaining) == set(hashes[2:])
