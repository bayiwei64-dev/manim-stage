"""Configuration, pure-ASCII render workdir resolution, quality/aspect presets, and PATH re-exports."""

from __future__ import annotations

import os
import sys  # noqa: F401 - kept on module for callers/tests inspecting config.sys.executable
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from app.path_discovery import (
    _discover_bundled_ffmpeg_dirs,
    _discover_unix_tool_dirs,
    _discover_windows_tool_dirs,
    _read_windows_registry_path,
    build_augmented_path,
    build_subprocess_env,
    discover_managed_tinytex_bin_dirs,
    is_ascii_path,
    resolve_tinytex_dir,
    resolve_windows_public_ascii_dir,
)

APP_NAME = "ManimStage"
APP_VERSION = "2.2.0"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765

DEFAULT_ALLOWED_ORIGINS: list[str] = [
    "http://127.0.0.1:8765",
    "http://localhost:8765",
    "http://[::1]:8765",
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://[::1]:5173",
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
]

# Backwards-compatible alias
ALLOWED_ORIGINS: list[str] = list(DEFAULT_ALLOWED_ORIGINS)

ALLOWED_HOSTS: frozenset[str] = frozenset({"127.0.0.1", "localhost", "::1", "[::1]", "testserver"})

CACHE_MAX_FILES = 60
CACHE_MAX_BYTES = 500 * 1024 * 1024  # 500 MiB

QualityName = Literal["draft", "preview", "hd720", "hd1080"]
AspectRatio = Literal["16:9", "9:16", "1:1"]
OutputFormat = Literal["mp4", "gif", "webm", "png"]


@dataclass(frozen=True, slots=True)
class QualityPreset:
    name: QualityName
    resolution: str
    width: int
    height: int
    fps: int
    timeout_seconds: int
    is_preview: bool


@dataclass(frozen=True, slots=True)
class RenderProfile:
    quality: QualityName
    aspect_ratio: AspectRatio
    output_format: OutputFormat
    transparent: bool
    width: int
    height: int
    resolution: str
    fps: int
    frame_width: float
    frame_height: float
    timeout_seconds: int
    is_preview: bool


QUALITY_PRESETS: dict[QualityName, QualityPreset] = {
    "draft": QualityPreset(
        name="draft",
        resolution="640,360",
        width=640,
        height=360,
        fps=12,
        timeout_seconds=90,
        is_preview=True,
    ),
    "preview": QualityPreset(
        name="preview",
        resolution="854,480",
        width=854,
        height=480,
        fps=15,
        timeout_seconds=90,
        is_preview=True,
    ),
    "hd720": QualityPreset(
        name="hd720",
        resolution="1280,720",
        width=1280,
        height=720,
        fps=30,
        timeout_seconds=300,
        is_preview=False,
    ),
    "hd1080": QualityPreset(
        name="hd1080",
        resolution="1920,1080",
        width=1920,
        height=1080,
        fps=60,
        timeout_seconds=300,
        is_preview=False,
    ),
}

# Square-pixel Manim logical frame bounds (frame_height=8.0 across all aspect ratios)
ASPECT_RATIO_FRAMES: dict[AspectRatio, tuple[float, float]] = {
    "16:9": (16.0 / 9.0 * 8.0, 8.0),
    "9:16": (4.5, 8.0),
    "1:1": (8.0, 8.0),
}

# (width, height, fps) matrix keyed by (aspect_ratio, quality)
RESOLUTION_MATRIX: dict[AspectRatio, dict[QualityName, tuple[int, int, int]]] = {
    "16:9": {
        "draft": (640, 360, 12),
        "preview": (854, 480, 15),
        "hd720": (1280, 720, 30),
        "hd1080": (1920, 1080, 60),
    },
    "9:16": {
        "draft": (360, 640, 12),
        "preview": (480, 854, 15),
        "hd720": (720, 1280, 30),
        "hd1080": (1080, 1920, 60),
    },
    "1:1": {
        "draft": (480, 480, 12),
        "preview": (600, 600, 15),
        "hd720": (720, 720, 30),
        "hd1080": (1080, 1080, 60),
    },
}

GIF_FPS_CAPS: dict[QualityName, int] = {
    "draft": 10,
    "preview": 12,
    "hd720": 15,
    "hd1080": 15,
}


def get_allowed_origins() -> list[str]:
    """Return strict localhost + Tauri CORS/Origin allowlist plus dynamic port & extra origins."""
    origins: list[str] = list(DEFAULT_ALLOWED_ORIGINS)

    # Desktop sidecar and CLI `--port` pass the active loopback port via MANIM_STAGE_PORT so
    # CORS/CSRF checks stay pinned to the exact bound port instead of using wildcard origins.
    port_raw = os.environ.get("MANIM_STAGE_PORT", "").strip()
    if port_raw.isdigit():
        port_num = int(port_raw)
        if 1 <= port_num <= 65535:
            for dynamic_origin in (
                f"http://127.0.0.1:{port_num}",
                f"http://localhost:{port_num}",
                f"http://[::1]:{port_num}",
            ):
                if dynamic_origin not in origins:
                    origins.append(dynamic_origin)

    extra_raw = os.environ.get("MANIM_STAGE_ALLOWED_ORIGINS", "").strip()
    if extra_raw:
        for item in extra_raw.split(","):
            cleaned = item.strip().rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
    return origins


def resolve_render_profile(
    quality: QualityName,
    aspect_ratio: AspectRatio = "16:9",
    output_format: OutputFormat = "mp4",
    transparent: bool = False,
) -> RenderProfile:
    """Resolve pixel resolution, fps, logical frame size, queue lane, and timeout."""
    base_preset = QUALITY_PRESETS[quality]
    width, height, preset_fps = RESOLUTION_MATRIX[aspect_ratio][quality]
    frame_width, frame_height = ASPECT_RATIO_FRAMES[aspect_ratio]
    fps = min(preset_fps, GIF_FPS_CAPS[quality]) if output_format == "gif" else preset_fps

    # Still PNG (-s) and draft/preview MP4 use the preemptible single-flight preview lane;
    # HD MP4, GIF, and WebM exports run on the non-preempted export lane.
    if output_format == "png":
        is_preview = True
    elif output_format == "mp4":
        is_preview = base_preset.is_preview
    else:
        is_preview = False

    return RenderProfile(
        quality=quality,
        aspect_ratio=aspect_ratio,
        output_format=output_format,
        transparent=transparent,
        width=width,
        height=height,
        resolution=f"{width},{height}",
        fps=fps,
        frame_width=frame_width,
        frame_height=frame_height,
        timeout_seconds=base_preset.timeout_seconds,
        is_preview=is_preview,
    )


@dataclass(frozen=True, slots=True)
class WorkDirs:
    root: Path
    cache_dir: Path
    media_dir: Path
    jobs_dir: Path
    ascii_ok: bool


def resolve_work_dir() -> Path:
    """Resolve an isolated pure-ASCII render workdir outside the project workspace.

    pdflatex/dvisvgm frequently fail when temporary directories contain non-ASCII characters
    (e.g. CJK Windows user profiles), so non-ASCII candidates are skipped in favor of an
    ASCII fallback.

    Priority order:
    1. ``MANIM_STAGE_WORKDIR`` environment variable (if set and non-empty).
    2. Legacy ``MANIM_STUDIO_WORKDIR`` environment variable (if set and non-empty).
    3. ``%LOCALAPPDATA%\\manim-stage\\work`` on Windows (or ``~/.cache/manim-stage/work`` on Unix),
       only if purely ASCII.
    4. ``%TEMP%\\manim-stage-work`` (``tempfile.gettempdir()``), only if purely ASCII.
    5. Windows non-admin fallback: ``%PUBLIC%\\manim_stage_work``, if purely ASCII and writable.
    6. Final fallback: ``C:\\manim_stage_work`` on Windows, ``/tmp/manim-stage-work`` on Unix.
    """
    for env_key in ("MANIM_STAGE_WORKDIR", "MANIM_STUDIO_WORKDIR"):
        env_override = os.environ.get(env_key, "").strip()
        if env_override:
            return Path(env_override).expanduser().resolve()

    candidates: list[Path] = []

    if os.name == "nt":
        local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
        if local_app_data:
            candidates.append(Path(local_app_data) / "manim-stage" / "work")
    else:
        xdg_cache = os.environ.get("XDG_CACHE_HOME", "").strip()
        if xdg_cache:
            candidates.append(Path(xdg_cache) / "manim-stage" / "work")
        else:
            candidates.append(Path.home() / ".cache" / "manim-stage" / "work")

    temp_dir = tempfile.gettempdir()
    if temp_dir:
        candidates.append(Path(temp_dir) / "manim-stage-work")

    for candidate in candidates:
        resolved = candidate.resolve()
        if is_ascii_path(resolved):
            return resolved

    if os.name == "nt":
        public_fallback = resolve_windows_public_ascii_dir("manim_stage_work")
        if public_fallback is not None:
            return public_fallback
        return Path("C:/manim_stage_work")
    return Path("/tmp/manim-stage-work")


def resolve_static_dir(explicit: Path | None = None) -> Path | None:
    """Resolve built SPA directory containing index.html in strict priority order.

    1. Explicit ``static_dir`` argument
    2. ``MANIM_STAGE_STATIC_DIR`` environment variable
    3. Packaged ``backend/app/static``
    4. Sibling ``<repo_root>/frontend/dist``
    """
    candidates: list[Path] = []
    if explicit is not None:
        candidates.append(Path(explicit).expanduser().resolve())

    env_static = os.environ.get("MANIM_STAGE_STATIC_DIR", "").strip()
    if env_static:
        candidates.append(Path(env_static).expanduser().resolve())

    app_dir = Path(__file__).resolve().parent
    candidates.append(app_dir / "static")
    if len(app_dir.parents) >= 2:
        candidates.append(app_dir.parents[1] / "frontend" / "dist")

    for candidate in candidates:
        if (candidate / "index.html").is_file():
            return candidate
    return None


def ensure_work_dirs(root: Path | None = None) -> WorkDirs:
    """Ensure the isolated workdir and its cache/media/jobs subdirectories exist."""
    work_root = (root or resolve_work_dir()).resolve()
    cache_dir = work_root / "cache"
    media_dir = work_root / "media"
    jobs_dir = work_root / "jobs"

    for directory in (work_root, cache_dir, media_dir, jobs_dir):
        directory.mkdir(parents=True, exist_ok=True)

    return WorkDirs(
        root=work_root,
        cache_dir=cache_dir,
        media_dir=media_dir,
        jobs_dir=jobs_dir,
        ascii_ok=is_ascii_path(work_root),
    )


__all__ = [
    "ALLOWED_HOSTS",
    "ALLOWED_ORIGINS",
    "APP_NAME",
    "APP_VERSION",
    "ASPECT_RATIO_FRAMES",
    "AspectRatio",
    "CACHE_MAX_BYTES",
    "CACHE_MAX_FILES",
    "DEFAULT_ALLOWED_ORIGINS",
    "DEFAULT_HOST",
    "DEFAULT_PORT",
    "GIF_FPS_CAPS",
    "OutputFormat",
    "QUALITY_PRESETS",
    "QualityName",
    "QualityPreset",
    "RESOLUTION_MATRIX",
    "RenderProfile",
    "WorkDirs",
    "_discover_bundled_ffmpeg_dirs",
    "_discover_unix_tool_dirs",
    "_discover_windows_tool_dirs",
    "_read_windows_registry_path",
    "build_augmented_path",
    "build_subprocess_env",
    "discover_managed_tinytex_bin_dirs",
    "ensure_work_dirs",
    "get_allowed_origins",
    "is_ascii_path",
    "resolve_render_profile",
    "resolve_static_dir",
    "resolve_tinytex_dir",
    "resolve_work_dir",
]
