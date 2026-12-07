"""Configuration, pure-ASCII render workdir resolution, quality presets, and PATH helpers."""

from __future__ import annotations

import os
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

APP_VERSION = "1.0.0"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765

ALLOWED_ORIGINS: list[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

CACHE_MAX_FILES = 60
CACHE_MAX_BYTES = 500 * 1024 * 1024  # 500 MiB

QualityName = Literal["draft", "preview", "hd720", "hd1080"]
AspectRatio = Literal["16:9", "9:16", "1:1"]
OutputFormat = Literal["mp4", "gif"]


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


def resolve_render_profile(
    quality: QualityName,
    aspect_ratio: AspectRatio = "16:9",
    output_format: OutputFormat = "mp4",
) -> RenderProfile:
    """Resolve pixel resolution, fps, logical frame size, and timeout for a render request."""
    base_preset = QUALITY_PRESETS[quality]
    width, height, preset_fps = RESOLUTION_MATRIX[aspect_ratio][quality]
    frame_width, frame_height = ASPECT_RATIO_FRAMES[aspect_ratio]
    fps = min(preset_fps, GIF_FPS_CAPS[quality]) if output_format == "gif" else preset_fps
    # GIF exports run in the export queue so rapid preview edits never cancel an active GIF export
    is_preview = base_preset.is_preview and output_format == "mp4"
    return RenderProfile(
        quality=quality,
        aspect_ratio=aspect_ratio,
        output_format=output_format,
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


def is_ascii_path(path: Path | str) -> bool:
    """Return True if the full string representation of path contains only ASCII characters."""
    return str(path).isascii()


def resolve_work_dir() -> Path:
    """Resolve an isolated pure-ASCII render workdir outside the project workspace.

    Priority order:
    1. ``MANIM_STUDIO_WORKDIR`` environment variable (if set and non-empty).
    2. ``%LOCALAPPDATA%\\manim-studio\\work`` on Windows (or ``~/.cache/manim-studio/work`` on Unix),
       only if purely ASCII.
    3. ``%TEMP%\\manim-studio-work`` (``tempfile.gettempdir()``), only if purely ASCII.
    4. Fallback: ``C:\\manim_studio_work`` on Windows, ``/tmp/manim-studio-work`` on Unix.
    """
    env_override = os.environ.get("MANIM_STUDIO_WORKDIR", "").strip()
    if env_override:
        return Path(env_override).expanduser().resolve()

    candidates: list[Path] = []

    if os.name == "nt":
        local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
        if local_app_data:
            candidates.append(Path(local_app_data) / "manim-studio" / "work")
    else:
        xdg_cache = os.environ.get("XDG_CACHE_HOME", "").strip()
        if xdg_cache:
            candidates.append(Path(xdg_cache) / "manim-studio" / "work")
        else:
            candidates.append(Path.home() / ".cache" / "manim-studio" / "work")

    temp_dir = tempfile.gettempdir()
    if temp_dir:
        candidates.append(Path(temp_dir) / "manim-studio-work")

    for candidate in candidates:
        resolved = candidate.resolve()
        if is_ascii_path(resolved):
            return resolved

    if os.name == "nt":
        return Path("C:/manim_studio_work")
    return Path("/tmp/manim-studio-work")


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


def _read_windows_registry_path() -> list[str]:
    """Read User & Machine PATH from Windows registry so newly winget-installed tools work immediately."""
    if sys.platform != "win32":
        return []

    entries: list[str] = []
    try:
        import winreg  # type: ignore[import-not-found]

        registry_locations = [
            (winreg.HKEY_CURRENT_USER, r"Environment"),
            (
                winreg.HKEY_LOCAL_MACHINE,
                r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
            ),
        ]
        for hive, subkey in registry_locations:
            try:
                with winreg.OpenKey(hive, subkey) as key:
                    raw_value, _ = winreg.QueryValueEx(key, "Path")
                    if isinstance(raw_value, str):
                        expanded = os.path.expandvars(raw_value)
                        entries.extend(p for p in expanded.split(os.pathsep) if p.strip())
            except OSError:
                continue
    except Exception:
        return []
    return entries


def _discover_windows_tool_dirs() -> list[str]:
    """Discover common WinGet, FFmpeg, MiKTeX, TeX Live, and TinyTeX bin directories on Windows."""
    if sys.platform != "win32":
        return []

    found: list[str] = []
    local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
    program_files = os.environ.get("PROGRAMFILES", r"C:\Program Files").strip()
    user_profile = os.environ.get("USERPROFILE", "").strip()

    static_candidates: list[Path] = []
    if local_app_data:
        lad = Path(local_app_data)
        static_candidates.extend(
            [
                lad / "Microsoft" / "WinGet" / "Links",
                lad / "Programs" / "ffmpeg" / "bin",
                lad / "Programs" / "texlive" / "bin" / "windows",
                lad / "Programs" / "MiKTeX" / "miktex" / "bin" / "x64",
                lad / "Programs" / "MiKTeX" / "miktex" / "bin",
                lad / "Programs" / "TinyTeX" / "bin" / "windows",
                lad / "Programs" / "TinyTeX" / "bin" / "win32",
            ]
        )

        # Scan WinGet packages for ffmpeg and MiKTeX installs
        winget_packages = lad / "Microsoft" / "WinGet" / "Packages"
        if winget_packages.is_dir():
            try:
                for pkg_dir in winget_packages.iterdir():
                    lower_name = pkg_dir.name.lower()
                    if "ffmpeg" in lower_name:
                        for bin_dir in pkg_dir.rglob("bin"):
                            if bin_dir.is_dir() and (bin_dir / "ffmpeg.exe").is_file():
                                found.append(str(bin_dir))
                        if (pkg_dir / "ffmpeg.exe").is_file():
                            found.append(str(pkg_dir))
                    elif "miktex" in lower_name:
                        for candidate in (
                            pkg_dir / "miktex" / "bin" / "x64",
                            pkg_dir / "miktex" / "bin",
                        ):
                            if candidate.is_dir():
                                found.append(str(candidate))
            except OSError:
                pass

    if program_files:
        pf = Path(program_files)
        static_candidates.extend(
            [
                pf / "MiKTeX" / "miktex" / "bin" / "x64",
                pf / "MiKTeX" / "miktex" / "bin",
                pf / "ffmpeg" / "bin",
            ]
        )

    if user_profile:
        up = Path(user_profile)
        static_candidates.extend(
            [
                up / "scoop" / "shims",
                up / "AppData" / "Roaming" / "TinyTeX" / "bin" / "windows",
                up / "AppData" / "Roaming" / "TinyTeX" / "bin" / "win32",
            ]
        )

    static_candidates.append(Path(r"C:\ProgramData\chocolatey\bin"))

    # TeX Live installations (e.g. C:\texlive\2024\bin\windows)
    texlive_root = Path(r"C:\texlive")
    if texlive_root.is_dir():
        try:
            for year_dir in sorted(texlive_root.iterdir(), reverse=True):
                for bin_sub in ("windows", "win32"):
                    candidate = year_dir / "bin" / bin_sub
                    if candidate.is_dir():
                        found.append(str(candidate))
        except OSError:
            pass

    for path in static_candidates:
        if path.is_dir():
            found.append(str(path))

    return found


def _discover_unix_tool_dirs() -> list[str]:
    """Discover common Homebrew, MacTeX, TeX Live, and TinyTeX directories on macOS/Linux."""
    if sys.platform == "win32":
        return []

    found: list[str] = []
    candidates = [
        Path("/opt/homebrew/bin"),
        Path("/usr/local/bin"),
        Path("/Library/TeX/texbin"),
        Path.home() / ".local" / "bin",
    ]
    for path in candidates:
        if path.is_dir():
            found.append(str(path))

    for tex_root in (Path("/usr/local/texlive"), Path.home() / ".TinyTeX"):
        if tex_root.is_dir():
            try:
                for bin_dir in tex_root.glob("**/bin/*"):
                    if bin_dir.is_dir():
                        found.append(str(bin_dir))
            except OSError:
                pass

    return found


def build_augmented_path(base_path: str | None = None) -> str:
    """Build an augmented PATH that discovers venv scripts, WinGet FFmpeg, and MiKTeX/TeX Live."""
    raw_base = os.environ.get("PATH", "") if base_path is None else base_path
    base_entries = [p for p in raw_base.split(os.pathsep) if p.strip()]

    python_bin_dir = str(Path(sys.executable).resolve().parent)

    priority_dirs: list[str] = [python_bin_dir]
    if sys.platform == "win32":
        priority_dirs.extend(_discover_windows_tool_dirs())
        extra_dirs = _read_windows_registry_path()
    else:
        priority_dirs.extend(_discover_unix_tool_dirs())
        extra_dirs = []

    # Keep WindowsApps store-alias directory at the very end so real tools win
    normal_entries: list[str] = []
    deferred_entries: list[str] = []
    seen: set[str] = set()

    def _add(entry: str) -> None:
        cleaned = entry.strip().strip('"')
        if not cleaned:
            return
        norm = os.path.normcase(os.path.normpath(cleaned))
        if norm in seen:
            return
        seen.add(norm)
        if sys.platform == "win32" and "microsoft\\windowsapps" in norm:
            deferred_entries.append(cleaned)
        else:
            normal_entries.append(cleaned)

    for entry in priority_dirs:
        _add(entry)
    for entry in base_entries:
        _add(entry)
    for entry in extra_dirs:
        _add(entry)

    return os.pathsep.join(normal_entries + deferred_entries)


def build_subprocess_env(extra: dict[str, str] | None = None) -> dict[str, str]:
    """Create a UTF-8 safe subprocess environment with augmented PATH and no ANSI colors."""
    env = os.environ.copy()
    env["PATH"] = build_augmented_path(env.get("PATH", ""))
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    env["NO_COLOR"] = "1"
    env["RICH_NO_COLOR"] = "1"
    env["COLUMNS"] = "240"
    env["TERM"] = "dumb"
    if extra:
        env.update(extra)
    return env
