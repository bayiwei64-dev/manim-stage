"""Render manager: dual-lane queue orchestration, L1 cache coordination, and replayable SSE."""

from __future__ import annotations

import asyncio
import json
import shutil
import subprocess
import sys
import threading
import time
import uuid
from collections import OrderedDict, deque
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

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
from app.services.render_cache import RenderCache, compute_content_hash
from app.services.render_process import (
    build_manim_command,
    build_missing_media_error,
    build_popen_kwargs,
    count_animation_steps,
    find_rendered_media,
    kill_process_tree,
    looks_like_partial_cache_corruption,
    parse_progress_from_log_line,
    publish_stage_label,
    purge_partial_video_cache,
    remux_mp4_faststart,
    strip_background_color_assignments,
)

_MAX_RETAINED_JOBS = 120
_TERMINAL_EVENTS = frozenset({"done", "error", "cancelled"})


@dataclass
class RenderJob:
    """In-memory render job record with replayable event history for race-free SSE.

    Why we keep an append-only ``events`` backlog: ``POST /api/render`` starts execution
    before the browser opens ``GET /api/render/{jobId}/events``. Replaying ``events`` under
    ``events_lock`` before registering the live subscriber queue eliminates missed progress
    updates or terminal events on fast/cached jobs.
    """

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
    """Orchestrates dual-lane Manim renders, L1 caching, cancellation, and SSE log streaming.

    Two independent worker lanes separate interactive previews from heavy exports:
    - **Preview lane** (draft/preview MP4 & still PNG): single-flight with immediate
      preemption. Submitting a new preview supersedes any pending or running preview and
      terminates its process tree so rapid scene edits never pile up stale renders.
    - **Export lane** (720p/1080p MP4, GIF, WebM): strict FIFO queue that is never
      preempted by preview activity, protecting long exports from accidental cancellation.
    """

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
        self._cache = RenderCache(
            cache_dir=self._work_dirs.cache_dir,
            max_files=cache_max_files,
            max_bytes=cache_max_bytes,
        )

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

        if not req.disableCache and self._cache.lookup(content_hash, ext) is not None:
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
        # Single-flight preemption: swap the pending slot atomically under _queue_lock, then
        # terminate superseded jobs outside the lock so process-tree teardown never blocks
        # concurrent submissions or export worker state transitions.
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
        return build_manim_command(
            python_executable=self._python_executable,
            media_dir=self._work_dirs.media_dir,
            scene_file=scene_file,
            scene_class_name=scene_class_name,
            profile=profile,
            out_name=out_name,
            disable_cache=disable_cache,
            config_file=config_file,
            manim_version=manim_version,
        )

    def _find_rendered_media(
        self, out_name: str, ext: OutputFormat, start_wall_time: float
    ) -> Path | None:
        return find_rendered_media(
            media_dir=self._work_dirs.media_dir,
            out_name=out_name,
            ext=ext,
            start_wall_time=start_wall_time,
        )

    def _atomic_publish(
        self, source_file: Path, content_hash: str, job_id: str, ext: OutputFormat = "mp4"
    ) -> Path:
        return self._cache.atomic_publish(
            source_file=source_file,
            content_hash=content_hash,
            job_id=job_id,
            ext=ext,
        )

    def _prune_cache(self) -> None:
        """Keep at most cache_max_files and cache_max_bytes in cache_dir using LRU (mtime)."""
        self._cache.prune()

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
        env = build_subprocess_env()
        popen_kwargs = build_popen_kwargs(job_dir=job_dir, env=env)

        job.emit_status(
            "running",
            5,
            tr(lang, "Starting Manim render engine...", "正在启动 Manim 渲染引擎..."),
        )

        # Allow at most one automatic self-healing retry with `--disable_caching` if Manim
        # fails due to corrupted `partial_movie_files` left behind by a previously killed job.
        max_attempts = 1 if job.disable_cache else 2
        timer: threading.Timer | None = None
        proc: subprocess.Popen[str] | None = None
        log_lines: list[str] = []

        try:
            for attempt in range(max_attempts):
                disable_cache_for_attempt = job.disable_cache or attempt > 0
                start_wall = time.time()
                log_lines = []
                timed_out = threading.Event()
                timer = None
                proc = None

                cmd = self._build_manim_command(
                    scene_file=scene_file,
                    scene_class_name=job.scene_class_name,
                    profile=profile,
                    out_name=out_name,
                    disable_cache=disable_cache_for_attempt,
                    config_file=config_file,
                    manim_version=manim_version,
                )

                proc = self._popen_factory(cmd, **popen_kwargs)
                with job.proc_lock:
                    job.process = proc

                # Re-check cancellation after registering job.process to close the race window
                # where cancel() ran while Popen() was still spawning.
                if job.cancel_event.is_set():
                    kill_process_tree(proc)
                    job.finish_cancelled(job.cancel_reason or "cancelled")
                    return

                def _on_timeout(
                    target_proc: subprocess.Popen[str] = proc,
                    timeout_flag: threading.Event = timed_out,
                ) -> None:
                    timeout_flag.set()
                    kill_process_tree(target_proc)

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
                timer.cancel()
                timer = None
                with job.proc_lock:
                    job.process = None
                if proc.stdout is not None:
                    try:
                        proc.stdout.close()
                    except OSError:
                        pass
                proc = None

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
                    if (
                        attempt == 0
                        and max_attempts > 1
                        and looks_like_partial_cache_corruption(combined_log)
                    ):
                        purge_partial_video_cache(self._work_dirs.media_dir)
                        job.emit_status(
                            "running",
                            8,
                            tr(
                                lang,
                                "Detected corrupted partial cache; retrying cleanly...",
                                "检测到 Manim 局部缓存损坏，正在自动清理并重试...",
                            ),
                        )
                        continue

                    err = parse_render_error(
                        combined_log,
                        scene_file_name="scene.py",
                        return_code=returncode,
                        lang=lang,
                    )
                    job.finish_error(err)
                    return

                break

            rendered_media = self._find_rendered_media(
                out_name=out_name, ext=ext, start_wall_time=start_wall
            )
            if rendered_media is None:
                job.finish_error(build_missing_media_error(ext, "\n".join(log_lines), lang))
                return

            publish_source = (
                remux_mp4_faststart(rendered_media, env) if ext == "mp4" else rendered_media
            )
            job.emit_status("running", 98, publish_stage_label(ext, lang))
            self._atomic_publish(publish_source, job.content_hash, job.job_id, ext=ext)

            for temp_media in {rendered_media, publish_source}:
                try:
                    temp_media.unlink()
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
                except TimeoutError:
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


__all__ = [
    "RenderJob",
    "RenderManager",
    "compute_content_hash",
    "count_animation_steps",
    "kill_process_tree",
    "parse_progress_from_log_line",
    "strip_background_color_assignments",
]
