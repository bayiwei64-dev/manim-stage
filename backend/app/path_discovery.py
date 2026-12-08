"""Cross-platform tool and PATH discovery for ManimStage subprocesses.

Separates OS-specific binary lookup (bundled FFmpeg, managed TinyTeX, Windows registry/WinGet/
MiKTeX/TeX Live, and Unix Homebrew/MacTeX) from static app configuration and render presets.
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path


def is_ascii_path(path: Path | str) -> bool:
    """Return True if the full string representation of path contains only ASCII characters."""
    return str(path).isascii()


def _is_writable_dir(target: Path) -> bool:
    """Return True if target (or its existing parent directory) allows creating a temporary file."""
    if target.exists():
        if not target.is_dir():
            return False
        probe_dir = target
    elif target.parent.is_dir():
        probe_dir = target.parent
    else:
        return False

    try:
        with tempfile.TemporaryFile(dir=probe_dir):
            return True
    except OSError:
        return False


def resolve_windows_public_ascii_dir(dirname: str) -> Path | None:
    """Probe a writable pure-ASCII ``%PUBLIC%\\<dirname>`` fallback path on Windows."""
    public_dir = os.environ.get("PUBLIC", "").strip()
    if not public_dir:
        return None
    candidate = (Path(public_dir) / dirname).resolve()
    if not is_ascii_path(candidate):
        return None
    if _is_writable_dir(candidate):
        return candidate
    return None


def resolve_tinytex_dir() -> Path:
    """Resolve a pure-ASCII local directory for managed TinyTeX installation.

    Priority order:
    1. ``MANIM_STAGE_TINYTEX_DIR`` environment variable (if set and non-empty).
    2. Windows: ``%LOCALAPPDATA%\\manim-stage\\tinytex`` if ASCII, else writable ASCII
       ``%PUBLIC%\\manim_stage_tinytex``, else ``C:\\manim_stage_tinytex``.
    3. Unix: ``~/.local/share/manim-stage/tinytex`` if ASCII, else ``/tmp/manim-stage-tinytex``.
    """
    env_override = os.environ.get("MANIM_STAGE_TINYTEX_DIR", "").strip()
    if env_override:
        return Path(env_override).expanduser().resolve()

    if os.name == "nt":
        local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
        if local_app_data:
            candidate = (Path(local_app_data) / "manim-stage" / "tinytex").resolve()
            if is_ascii_path(candidate):
                return candidate
        public_fallback = resolve_windows_public_ascii_dir("manim_stage_tinytex")
        if public_fallback is not None:
            return public_fallback
        return Path("C:/manim_stage_tinytex")

    candidate = (Path.home() / ".local" / "share" / "manim-stage" / "tinytex").resolve()
    if is_ascii_path(candidate):
        return candidate
    return Path("/tmp/manim-stage-tinytex")


def discover_managed_tinytex_bin_dirs(tinytex_dir: Path | None = None) -> list[str]:
    """Discover executable bin directories inside the managed TinyTeX installation."""
    root = (tinytex_dir or resolve_tinytex_dir()).resolve()
    bin_root = root / "bin"
    if not bin_root.is_dir():
        return []

    found: list[str] = []
    seen: set[str] = set()

    def _add(path: Path) -> None:
        if not path.is_dir():
            return
        resolved = str(path.resolve())
        norm = os.path.normcase(os.path.normpath(resolved))
        if norm not in seen:
            seen.add(norm)
            found.append(resolved)

    for preferred in ("windows", "win32"):
        _add(bin_root / preferred)

    try:
        for child in sorted(bin_root.iterdir(), key=lambda p: p.name.lower()):
            if child.is_dir():
                _add(child)
    except OSError:
        pass

    return found


def _discover_bundled_ffmpeg_dirs() -> list[str]:
    """Discover bundled FFmpeg directories with highest priority for desktop packaging."""
    candidates: list[Path] = []

    env_ffmpeg = os.environ.get("MANIM_STAGE_FFMPEG_DIR", "").strip()
    if env_ffmpeg:
        ffmpeg_path = Path(env_ffmpeg).expanduser()
        candidates.append(ffmpeg_path)
        candidates.append(ffmpeg_path / "bin")

    env_resource = os.environ.get("MANIM_STAGE_RESOURCE_DIR", "").strip()
    if env_resource:
        res_root = Path(env_resource).expanduser()
        candidates.extend(
            [
                res_root / "runtime" / "ffmpeg" / "bin",
                res_root / "ffmpeg" / "bin",
                res_root / "ffmpeg",
            ]
        )

    exe_dir = Path(sys.executable).resolve().parent
    candidates.append(exe_dir / "ffmpeg" / "bin")
    if exe_dir.parent != exe_dir:
        candidates.append(exe_dir.parent / "ffmpeg" / "bin")
    if len(exe_dir.parents) >= 2:
        candidates.append(exe_dir.parents[1] / "ffmpeg" / "bin")

    found: list[str] = []
    seen: set[str] = set()
    for candidate in candidates:
        try:
            if not candidate.is_dir():
                continue
            resolved = str(candidate.resolve())
        except OSError:
            continue
        norm = os.path.normcase(os.path.normpath(resolved))
        if norm not in seen:
            seen.add(norm)
            found.append(resolved)
    return found


def _read_windows_registry_path() -> list[str]:
    """Read User & Machine PATH from Windows registry so newly installed tools work immediately."""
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
    """Build an augmented PATH prioritizing bundled FFmpeg, Python, TinyTeX, and system tools.

    On Windows, ``Microsoft\\WindowsApps`` is deferred to the end because its zero-byte
    Store aliases (e.g. ``python3.exe``) otherwise shadow real interpreters or tools.
    """
    raw_base = os.environ.get("PATH", "") if base_path is None else base_path
    base_entries = [p for p in raw_base.split(os.pathsep) if p.strip()]

    python_bin_dir = str(Path(sys.executable).resolve().parent)

    priority_dirs: list[str] = []
    # (a) Bundled FFmpeg directories (highest priority for standalone desktop builds)
    priority_dirs.extend(_discover_bundled_ffmpeg_dirs())
    # (b) Current Python executable directory
    priority_dirs.append(python_bin_dir)
    # (c) Managed TinyTeX bin directories
    priority_dirs.extend(discover_managed_tinytex_bin_dirs())
    # (d) Existing system / WinGet / Homebrew discovery
    if sys.platform == "win32":
        priority_dirs.extend(_discover_windows_tool_dirs())
        extra_dirs = _read_windows_registry_path()
    else:
        priority_dirs.extend(_discover_unix_tool_dirs())
        extra_dirs = []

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
    env["COLUMNS"] = "1000"
    env["TERM"] = "dumb"
    if extra:
        env.update(extra)
    return env
