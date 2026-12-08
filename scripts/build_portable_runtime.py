#!/usr/bin/env python3
"""Build a self-contained, relocatable Python 3.12 + Manim CE + FFmpeg runtime
for ManimStage Tauri v2 desktop packaging.

Output layout (default: desktop/src-tauri/resources/runtime/):
  runtime/
    python/        <- Astral python-build-standalone (3.12 install_only_stripped)
    backend/
      app/         <- Copied from backend/app/
    ffmpeg/
      bin/
        ffmpeg(.exe)
        ffprobe(.exe)

No LaTeX distribution is bundled (TinyTeX is installed on demand from the UI),
keeping the packaged desktop installer compact (~150-300 MB).
"""

from __future__ import annotations

import argparse
import os
import platform
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import tomllib
import urllib.request
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_DIR = REPO_ROOT / "desktop" / "src-tauri" / "resources" / "runtime"
DEFAULT_CACHE_DIR = REPO_ROOT / "desktop" / ".cache"

# Verified official Astral python-build-standalone release (install_only_stripped)
PINNED_PBS_TAG = "20261201"
PINNED_PYTHON_VERSION = "3.12.16"

USER_AGENT = "ManimStage-Desktop-Builder/2.2.0"

# Safe-to-prune stdlib directories/files not required by FastAPI / Uvicorn / Manim CE
PRUNE_STDLIB_DIRS = (
    "test",
    "idlelib",
    "tkinter",
    "turtledemo",
    "ensurepip",
    "pydoc_data",
    "lib2to3",
)

# Top-level directories inside standalone Python that are only for C compilation / Tcl-Tk
PRUNE_PYTHON_ROOT_DIRS = (
    "include",
    "libs",
    "tcl",
    "Tools",
    "Doc",
)

# Site-packages packages/dirs safe to remove at runtime
PRUNE_SITE_PACKAGES_PREFIXES = (
    "pip",
    "wheel",
)

# Heavy test suites inside site-packages (avoid removing numpy/testing or scipy/_lib)
PRUNE_SITE_TEST_PATHS = (
    "scipy/sparse/tests",
    "scipy/linalg/tests",
    "scipy/optimize/tests",
    "scipy/integrate/tests",
    "scipy/interpolate/tests",
    "scipy/signal/tests",
    "scipy/spatial/tests",
    "scipy/special/tests",
    "scipy/stats/tests",
    "scipy/fft/tests",
    "scipy/ndimage/tests",
    "scipy/io/tests",
    "scipy/cluster/tests",
    "scipy/constants/tests",
    "scipy/datasets/tests",
    "scipy/odr/tests",
    "scipy/misc/tests",
    "numpy/core/tests",
    "numpy/_core/tests",
    "numpy/linalg/tests",
    "numpy/fft/tests",
    "numpy/lib/tests",
    "numpy/ma/tests",
    "numpy/matrixlib/tests",
    "numpy/polynomial/tests",
    "numpy/random/tests",
    "numpy/typing/tests",
    "numpy/f2py/tests",
    "numpy/doc",
    "matplotlib/tests",
    "sympy/tests",
    "PIL/Tests",
    "manim/tests",
    "pydantic/tests",
)


# Core system shared libraries excluded from Linux runtime/lib bundling
LINUX_EXCLUDED_LIB_PREFIXES = (
    "libc.so",
    "libm.so",
    "libdl.so",
    "libpthread.so",
    "librt.so",
    "libresolv.so",
    "libgcc_s.so",
    "libstdc++.so",
    "ld-linux",
    "linux-vdso",
)

# Non-system macOS library prefixes that must be bundled & relinked for portability
MACOS_EXTERNAL_LIB_PREFIXES = (
    "/opt/homebrew/",
    "/usr/local/",
    "/opt/local/",
)


def detect_target_triple() -> str:
    sys_name = platform.system().lower()
    machine = platform.machine().lower()
    if machine in ("amd64", "x86_64", "x64"):
        arch = "x86_64"
    elif machine in ("arm64", "aarch64"):
        arch = "aarch64"
    else:
        raise RuntimeError(f"Unsupported CPU architecture: {machine}")

    if sys_name == "windows":
        if arch != "x86_64":
            raise RuntimeError(f"Unsupported Windows architecture: {arch}")
        return "x86_64-pc-windows-msvc"
    if sys_name == "darwin":
        return f"{arch}-apple-darwin"
    if sys_name == "linux":
        return f"{arch}-unknown-linux-gnu"
    raise RuntimeError(f"Unsupported OS: {sys_name}")


def download_file(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.is_file() and dest.stat().st_size > 0:
        print(f"[cache] Reusing {dest.name} ({dest.stat().st_size / (1024 * 1024):.1f} MB)")
        return dest

    print(f"[download] {url}")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    tmp = dest.with_suffix(dest.suffix + ".part")
    try:
        with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as out:
            total = int(resp.headers.get("Content-Length") or 0)
            downloaded = 0
            last_pct = -1
            while True:
                chunk = resp.read(256 * 1024)
                if not chunk:
                    break
                out.write(chunk)
                downloaded += len(chunk)
                if total > 0:
                    pct = int(downloaded * 100 / total)
                    if pct >= last_pct + 10 or pct == 100:
                        print(f"  ... {pct}% ({downloaded / (1024 * 1024):.1f} / {total / (1024 * 1024):.1f} MB)")
                        last_pct = pct
        tmp.replace(dest)
    except Exception:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        raise
    return dest


def safe_extract_tar(archive: Path, dest_dir: Path) -> None:
    dest_resolved = dest_dir.resolve()
    with tarfile.open(archive, "r:*") as tf:
        for member in tf.getmembers():
            target = (dest_resolved / member.name).resolve()
            if not str(target).startswith(str(dest_resolved)):
                raise RuntimeError(f"Blocked unsafe tar member path: {member.name}")
        if sys.version_info >= (3, 12):
            tf.extractall(dest_resolved, filter="data")
        else:
            tf.extractall(dest_resolved)


def safe_extract_zip(archive: Path, dest_dir: Path) -> None:
    dest_resolved = dest_dir.resolve()
    with zipfile.ZipFile(archive, "r") as zf:
        for info in zf.infolist():
            target = (dest_resolved / info.filename).resolve()
            if not str(target).startswith(str(dest_resolved)):
                raise RuntimeError(f"Blocked unsafe zip entry path: {info.filename}")
        zf.extractall(dest_resolved)


def _find_uv_standalone_python(triple: str) -> Path | None:
    """Reuse an already-installed official Astral python-build-standalone 3.12 from uv's cache."""
    # uv stores Astral python-build-standalone builds under:
    #   Windows: %APPDATA%\uv\python\cpython-3.12.*-windows-x86_64-none
    #   Unix:    ~/.local/share/uv/python/cpython-3.12.*-...
    uv_roots: list[Path] = []
    if os.name == "nt":
        if appdata := os.environ.get("APPDATA"):
            uv_roots.append(Path(appdata) / "uv" / "python")
        arch_hint = "windows-x86_64"
    else:
        uv_roots.append(Path.home() / ".local" / "share" / "uv" / "python")
        if "darwin" in triple:
            arch_hint = "macos-aarch64" if "aarch64" in triple else "macos-x86_64"
        else:
            arch_hint = "linux-aarch64" if "aarch64" in triple else "linux-x86_64"

    for root in uv_roots:
        if not root.is_dir():
            continue
        candidates = sorted(
            (p for p in root.glob(f"cpython-3.12.*-{arch_hint}*") if p.is_dir() and not p.is_symlink()),
            reverse=True,
        )
        for cand in candidates:
            exe = (cand / "python.exe") if os.name == "nt" else (cand / "bin" / "python3")
            if exe.is_file():
                return cand
    return None


def prepare_python_standalone(
    out_dir: Path,
    cache_dir: Path,
    triple: str,
    archive_override: Path | None,
    force_download_python: bool,
) -> Path:
    if archive_override is None and not force_download_python:
        uv_py = _find_uv_standalone_python(triple)
        if uv_py is not None:
            dst = out_dir / "python"
            print(f"[cache] Copying Astral standalone Python from uv cache: {uv_py}", flush=True)
            shutil.copytree(
                uv_py,
                dst,
                symlinks=(os.name != "nt"),
                ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.pyo", "EXTERNALLY-MANAGED"),
            )
            return get_portable_python_exe(out_dir)

    archive = fetch_python_standalone(cache_dir, triple, archive_override)
    print(f"[extract] Extracting {archive.name} -> {out_dir}...", flush=True)
    safe_extract_tar(archive, out_dir)
    return get_portable_python_exe(out_dir)


def fetch_python_standalone(cache_dir: Path, triple: str, archive_override: Path | None) -> Path:
    if archive_override is not None:
        if not archive_override.is_file():
            raise FileNotFoundError(f"Provided --python-archive does not exist: {archive_override}")
        return archive_override

    filename = f"cpython-{PINNED_PYTHON_VERSION}+{PINNED_PBS_TAG}-{triple}-install_only_stripped.tar.gz"
    url = f"https://github.com/astral-sh/python-build-standalone/releases/download/{PINNED_PBS_TAG}/{filename}"
    return download_file(url, cache_dir / filename)


def get_portable_python_exe(runtime_dir: Path) -> Path:
    if platform.system().lower() == "windows":
        candidates = [
            runtime_dir / "python" / "python.exe",
            runtime_dir / "python" / "Scripts" / "python.exe",
        ]
    else:
        candidates = [
            runtime_dir / "python" / "bin" / "python3",
            runtime_dir / "python" / "bin" / "python",
        ]
    for c in candidates:
        if c.is_file():
            return c
    raise FileNotFoundError(f"Portable python executable not found under {runtime_dir / 'python'}")


def read_backend_dependencies() -> list[str]:
    pyproject = REPO_ROOT / "backend" / "pyproject.toml"
    with open(pyproject, "rb") as f:
        data = tomllib.load(f)
    deps = data.get("project", {}).get("dependencies", [])
    if not deps:
        raise RuntimeError(f"No [project].dependencies found in {pyproject}")
    return [str(d) for d in deps]


def install_dependencies(portable_python: Path, deps: list[str]) -> None:
    print(f"[deps] Installing {len(deps)} backend dependencies into {portable_python}...")
    env = os.environ.copy()
    env.pop("PYTHONHOME", None)
    env.pop("VIRTUAL_ENV", None)
    env["PYTHONNOUSERSITE"] = "1"
    env["PYTHONUTF8"] = "1"
    env["PIP_DISABLE_PIP_VERSION_CHECK"] = "1"

    # Remove any PEP 668 EXTERNALLY-MANAGED marker inside the isolated portable runtime
    # On Unix, portable_python lives under runtime/python/bin/python3, so scan runtime/python/.
    py_root = (
        portable_python.parent.parent
        if portable_python.parent.name in ("bin", "Scripts")
        else portable_python.parent
    )
    for marker in py_root.rglob("EXTERNALLY-MANAGED"):
        marker.unlink(missing_ok=True)

    # Prefer `uv pip install --python` if available on PATH or ~/.local/bin (much faster & clean)
    uv_exe = shutil.which("uv")
    if not uv_exe:
        local_uv = Path.home() / ".local" / "bin" / ("uv.exe" if os.name == "nt" else "uv")
        if local_uv.is_file():
            uv_exe = str(local_uv)

    if uv_exe:
        cmd = [uv_exe, "pip", "install", "--python", str(portable_python), "--break-system-packages", *deps]
        print(f"[deps] Running: {' '.join(cmd)}", flush=True)
        res = subprocess.run(cmd, env=env, check=False)
        if res.returncode == 0:
            return
        print("[deps] uv pip install failed; falling back to python -m pip...", flush=True)

    # Fallback: ensure pip exists and install via pip --no-cache-dir
    check_pip = subprocess.run(
        [str(portable_python), "-m", "pip", "--version"],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if check_pip.returncode != 0:
        subprocess.run([str(portable_python), "-m", "ensurepip", "--upgrade"], env=env, check=True)

    cmd = [
        str(portable_python),
        "-m",
        "pip",
        "install",
        "--no-cache-dir",
        "--prefer-binary",
        "--break-system-packages",
        *deps,
    ]
    print(f"[deps] Running: {' '.join(cmd)}")
    subprocess.run(cmd, env=env, check=True)


def copy_backend_app(runtime_dir: Path) -> None:
    src = REPO_ROOT / "backend" / "app"
    dst = runtime_dir / "backend" / "app"
    if dst.exists():
        shutil.rmtree(dst)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(
        src,
        dst,
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.pyo", ".DS_Store"),
    )
    print(f"[backend] Copied {src} -> {dst}")


def _is_real_ffmpeg_binary(path: Path) -> bool:
    if not path.is_file():
        return False
    # Reject tiny Windows shim wrappers (e.g. WinGet/Scoop stub < 1 MB)
    return not (os.name == "nt" and path.stat().st_size < 1_000_000)


def _find_local_ffmpeg_pair(explicit_dir: Path | None) -> tuple[Path, Path] | None:
    exe_suffix = ".exe" if os.name == "nt" else ""
    ffmpeg_name = f"ffmpeg{exe_suffix}"
    ffprobe_name = f"ffprobe{exe_suffix}"

    search_dirs: list[Path] = []
    if explicit_dir:
        search_dirs.append(explicit_dir)
    if env_dir := os.environ.get("MANIM_STAGE_FFMPEG_DIR"):
        search_dirs.append(Path(env_dir))

    if os.name == "nt":
        local_app = os.environ.get("LOCALAPPDATA")
        if local_app:
            search_dirs.append(Path(local_app) / "Programs" / "ffmpeg" / "bin")
            winget_pkgs = Path(local_app) / "Microsoft" / "WinGet" / "Packages"
            if winget_pkgs.is_dir():
                for pkg in winget_pkgs.glob("Gyan.FFmpeg*"):
                    for bin_dir in pkg.rglob("bin"):
                        if bin_dir.is_dir():
                            search_dirs.append(bin_dir)
        search_dirs.append(Path(r"C:\ffmpeg\bin"))
    else:
        for d in ("/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"):
            search_dirs.append(Path(d))

    which_ffmpeg = shutil.which("ffmpeg")
    if which_ffmpeg:
        search_dirs.append(Path(which_ffmpeg).resolve().parent)

    for directory in search_dirs:
        if not directory.is_dir():
            continue
        ff = directory / ffmpeg_name
        fp = directory / ffprobe_name
        if _is_real_ffmpeg_binary(ff) and _is_real_ffmpeg_binary(fp):
            return ff, fp
    return None


def _download_ffmpeg_pair(cache_dir: Path) -> tuple[Path, Path]:
    sys_name = platform.system().lower()
    machine = platform.machine().lower()
    extract_root = cache_dir / f"ffmpeg-{sys_name}-{machine}"
    exe_suffix = ".exe" if os.name == "nt" else ""
    cached_ff = extract_root / f"ffmpeg{exe_suffix}"
    cached_fp = extract_root / f"ffprobe{exe_suffix}"
    if cached_ff.is_file() and cached_fp.is_file():
        print(f"[cache] Reusing extracted ffmpeg/ffprobe from {extract_root}")
        return cached_ff, cached_fp

    extract_root.mkdir(parents=True, exist_ok=True)

    if sys_name == "windows":
        archive = download_file(
            "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip",
            cache_dir / "ffmpeg-release-essentials.zip",
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            safe_extract_zip(archive, tmp_path)
            ff = next(tmp_path.rglob("ffmpeg.exe"), None)
            fp = next(tmp_path.rglob("ffprobe.exe"), None)
            if not ff or not fp:
                raise RuntimeError("Downloaded ffmpeg archive missing ffmpeg.exe/ffprobe.exe")
            shutil.copy2(ff, cached_ff)
            shutil.copy2(fp, cached_fp)
    elif sys_name == "linux":
        arch_tag = "linuxarm64" if machine in ("arm64", "aarch64") else "linux64"
        archive = download_file(
            f"https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-{arch_tag}-gpl.tar.xz",
            cache_dir / f"ffmpeg-master-latest-{arch_tag}-gpl.tar.xz",
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            safe_extract_tar(archive, tmp_path)
            ff = next(p for p in tmp_path.rglob("ffmpeg") if p.is_file())
            fp = next(p for p in tmp_path.rglob("ffprobe") if p.is_file())
            shutil.copy2(ff, cached_ff)
            shutil.copy2(fp, cached_fp)
    elif sys_name == "darwin":
        mac_arch = "arm64" if machine in ("arm64", "aarch64") else "amd64"
        ff_zip = download_file(
            f"https://ffmpeg.martin-riedl.de/redirect/latest/macos/{mac_arch}/release/ffmpeg.zip",
            cache_dir / f"ffmpeg-macos-{mac_arch}.zip",
        )
        fp_zip = download_file(
            f"https://ffmpeg.martin-riedl.de/redirect/latest/macos/{mac_arch}/release/ffprobe.zip",
            cache_dir / f"ffprobe-macos-{mac_arch}.zip",
        )
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            safe_extract_zip(ff_zip, tmp_path / "ff")
            safe_extract_zip(fp_zip, tmp_path / "fp")
            ff = next(p for p in (tmp_path / "ff").rglob("ffmpeg") if p.is_file())
            fp = next(p for p in (tmp_path / "fp").rglob("ffprobe") if p.is_file())
            shutil.copy2(ff, cached_ff)
            shutil.copy2(fp, cached_fp)
    else:
        raise RuntimeError(f"Unsupported platform for automatic ffmpeg download: {sys_name}")

    if os.name != "nt":
        for binary in (cached_ff, cached_fp):
            binary.chmod(binary.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    return cached_ff, cached_fp


def bundle_ffmpeg(runtime_dir: Path, cache_dir: Path, explicit_dir: Path | None, force_download: bool) -> None:
    pair = None if force_download else _find_local_ffmpeg_pair(explicit_dir)
    if pair is None:
        pair = _download_ffmpeg_pair(cache_dir)

    ff_src, fp_src = pair
    dst_dir = runtime_dir / "ffmpeg" / "bin"
    dst_dir.mkdir(parents=True, exist_ok=True)
    for src in (ff_src, fp_src):
        dst = dst_dir / src.name
        shutil.copy2(src, dst)
        if os.name != "nt":
            dst.chmod(dst.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        print(f"[ffmpeg] Bundled {src} -> {dst} ({dst.stat().st_size / (1024 * 1024):.1f} MB)")


def _remove_path(path: Path) -> int:
    """Remove a file or directory tree and return bytes reclaimed."""
    if not path.exists() and not path.is_symlink():
        return 0
    if path.is_symlink() or path.is_file():
        size = path.stat().st_size if path.is_file() else 0
        path.unlink(missing_ok=True)
        return size
    total = 0
    for root, _dirs, files in os.walk(path):
        for fname in files:
            fpath = Path(root) / fname
            try:
                total += fpath.stat().st_size
            except OSError:
                pass
    shutil.rmtree(path, ignore_errors=True)
    return total


def prune_runtime(runtime_dir: Path) -> None:
    py_root = runtime_dir / "python"
    reclaimed = 0

    # 1. Remove top-level C header / static lib / Tcl-Tk directories
    for dname in PRUNE_PYTHON_ROOT_DIRS:
        reclaimed += _remove_path(py_root / dname)

    # Locate Lib/ and site-packages/
    if os.name == "nt":
        lib_dir = py_root / "Lib"
        site_packages = lib_dir / "site-packages"
    else:
        lib_candidates = list((py_root / "lib").glob("python3.*"))
        lib_dir = lib_candidates[0] if lib_candidates else py_root / "lib"
        site_packages = lib_dir / "site-packages"

    # 2. Remove unused stdlib directories
    for dname in PRUNE_STDLIB_DIRS:
        reclaimed += _remove_path(lib_dir / dname)

    # 3. Remove pip / wheel (keep setuptools/dist-info in case runtime inspects metadata)
    if site_packages.is_dir():
        for entry in list(site_packages.iterdir()):
            name_lower = entry.name.lower()
            for prefix in PRUNE_SITE_PACKAGES_PREFIXES:
                if name_lower == prefix or name_lower.startswith(f"{prefix}-"):
                    reclaimed += _remove_path(entry)
                    break

        # Remove known heavy test suites in site-packages
        for rel in PRUNE_SITE_TEST_PATHS:
            reclaimed += _remove_path(site_packages / rel)

    # 4. Walk entire runtime to strip __pycache__, bytecode, debug symbols, and static link libs
    for root, dirs, files in os.walk(runtime_dir, topdown=True):
        root_path = Path(root)
        for d in list(dirs):
            if d == "__pycache__":
                reclaimed += _remove_path(root_path / d)
                dirs.remove(d)
        for fname in files:
            lower = fname.lower()
            if lower.endswith((".pyc", ".pyo", ".pdb", ".lib", ".a", ".h", ".hpp")):
                reclaimed += _remove_path(root_path / fname)

    print(f"[prune] Reclaimed {reclaimed / (1024 * 1024):.1f} MB from portable runtime")


def dir_size_bytes(path: Path) -> int:
    total = 0
    for root, _dirs, files in os.walk(path):
        for fname in files:
            fpath = Path(root) / fname
            try:
                total += fpath.stat().st_size
            except OSError:
                pass
    return total


def _get_site_packages_dir(runtime_dir: Path) -> Path:
    py_root = runtime_dir / "python"
    if os.name == "nt":
        return py_root / "Lib" / "site-packages"
    lib_candidates = sorted((py_root / "lib").glob("python3.*"))
    lib_dir = lib_candidates[0] if lib_candidates else py_root / "lib"
    return lib_dir / "site-packages"


def _is_external_macos_dep(dep: str) -> bool:
    return dep.startswith(MACOS_EXTERNAL_LIB_PREFIXES)


def _otool_install_id(binary: Path) -> str | None:
    res = subprocess.run(
        ["otool", "-D", str(binary)],
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        return None
    lines = [line.strip() for line in res.stdout.splitlines() if line.strip()]
    return lines[1] if len(lines) >= 2 else None


def _otool_dependencies(binary: Path) -> list[str]:
    res = subprocess.run(
        ["otool", "-L", str(binary)],
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        return []
    install_id = _otool_install_id(binary)
    deps: list[str] = []
    skipped_id = False
    lines = res.stdout.splitlines()
    for line in lines[1:]:
        stripped = line.strip()
        if not stripped:
            continue
        dep_path = stripped.split(" (", 1)[0].strip()
        if not dep_path:
            continue
        # For .dylib binaries, the first entry in `otool -L` is the library's own LC_ID_DYLIB, not a load dependency.
        if install_id and not skipped_id and dep_path == install_id:
            skipped_id = True
            continue
        deps.append(dep_path)
    return deps


def _iter_macos_macho_binaries(root: Path) -> list[Path]:
    if not root.is_dir():
        return []
    binaries: list[Path] = []
    for path in root.rglob("*"):
        if not path.is_file() or path.is_symlink():
            continue
        if path.suffix in (".so", ".dylib"):
            binaries.append(path)
    return sorted(binaries)


def _codesign_macos_adhoc(binary: Path) -> None:
    subprocess.run(
        ["codesign", "--force", "--sign", "-", str(binary)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )


def _relink_macos_dylibs_fallback(site_packages: Path, runtime_dir: Path) -> None:
    """Recursively copy non-system macOS dylibs into site-packages/.dylibs and relink via @loader_path."""
    dylibs_dir = site_packages / ".dylibs"
    dylibs_dir.mkdir(parents=True, exist_ok=True)
    runtime_resolved = runtime_dir.resolve()

    copied_by_name: dict[str, Path] = {}
    queue: list[tuple[Path, tuple[Path, ...] | None]] = []
    seen_targets: set[Path] = set()
    modified_binaries: set[Path] = set()

    for binary in _iter_macos_macho_binaries(site_packages):
        deps = _otool_dependencies(binary)
        if any(_is_external_macos_dep(d) for d in deps):
            queue.append((binary, None))

    while queue:
        binary, orig_parent = queue.pop(0)
        resolved_bin = binary.resolve()
        if resolved_bin in seen_targets:
            continue
        seen_targets.add(resolved_bin)

        deps = _otool_dependencies(binary)
        is_in_dylibs = binary.parent.resolve() == dylibs_dir.resolve()
        rel_to_dylibs = os.path.relpath(dylibs_dir, binary.parent).replace(os.sep, "/")

        # Update install ID for copied dylibs inside .dylibs/
        if is_in_dylibs:
            binary.chmod(binary.stat().st_mode | stat.S_IWUSR | stat.S_IRUSR | stat.S_IXUSR)
            subprocess.run(
                ["install_name_tool", "-id", f"@loader_path/{binary.name}", str(binary)],
                check=True,
            )
            modified_binaries.add(binary)

        for dep in deps:
            src_dep: Path | None = None
            if _is_external_macos_dep(dep):
                candidate = Path(dep)
                if candidate.is_file():
                    src_dep = candidate
            elif orig_parent is not None and dep.startswith("@loader_path/"):
                rel_part = dep[len("@loader_path/") :]
                for base_dir in orig_parent:
                    candidate = (base_dir / rel_part).resolve()
                    if candidate.is_file() and not str(candidate).startswith(str(runtime_resolved)):
                        src_dep = candidate
                        break

            if src_dep is None:
                continue

            dep_basename = Path(dep).name
            # Skip self-install-id line in otool -L output
            if is_in_dylibs and dep_basename == binary.name:
                continue

            dst_dylib = dylibs_dir / dep_basename
            if dep_basename not in copied_by_name:
                real_src = src_dep.resolve()
                shutil.copy2(real_src, dst_dylib)
                dst_dylib.chmod(0o755)
                copied_by_name[dep_basename] = dst_dylib
                queue.append((dst_dylib, (real_src.parent, src_dep.parent)))

            new_ref = (
                f"@loader_path/{dep_basename}"
                if is_in_dylibs
                else f"@loader_path/{rel_to_dylibs}/{dep_basename}"
            )
            if dep != new_ref:
                binary.chmod(binary.stat().st_mode | stat.S_IWUSR)
                subprocess.run(
                    ["install_name_tool", "-change", dep, new_ref, str(binary)],
                    check=True,
                )
                modified_binaries.add(binary)

    for binary in sorted(modified_binaries):
        _codesign_macos_adhoc(binary)

    print(
        f"[native-macos] Bundled {len(copied_by_name)} dylib(s) into {dylibs_dir} "
        f"and re-signed {len(modified_binaries)} Mach-O binary(ies)",
        flush=True,
    )


def _bundle_macos_native_libs(runtime_dir: Path) -> None:
    site_packages = _get_site_packages_dir(runtime_dir)
    if not site_packages.is_dir():
        return

    affected_dirs: set[Path] = set()
    for binary in _iter_macos_macho_binaries(site_packages):
        deps = _otool_dependencies(binary)
        if any(_is_external_macos_dep(d) for d in deps):
            rel = binary.relative_to(site_packages)
            pkg_dir = site_packages / rel.parts[0] if len(rel.parts) > 1 else site_packages
            affected_dirs.add(pkg_dir)

    if not affected_dirs:
        print("[native-macos] No external Homebrew/local dylib references found in site-packages.", flush=True)
        return

    delocate_exe = shutil.which("delocate-path")
    if not delocate_exe:
        candidate = Path(sys.executable).parent / "delocate-path"
        if candidate.is_file():
            delocate_exe = str(candidate)

    if delocate_exe:
        for pkg_dir in sorted(affected_dirs):
            print(f"[native-macos] Running delocate-path on {pkg_dir}...", flush=True)
            res = subprocess.run(
                [delocate_exe, "-L", ".dylibs", str(pkg_dir)],
                capture_output=True,
                text=True,
                check=False,
            )
            if res.returncode != 0:
                print(
                    f"[native-macos] delocate-path failed for {pkg_dir} (exit {res.returncode}): "
                    f"{res.stderr.strip() or res.stdout.strip()}",
                    flush=True,
                )

    # Rewrite any bundled .dylib self install-IDs (LC_ID_DYLIB) that still point to Homebrew/local paths
    # so both LC_ID_DYLIB and LC_LOAD_DYLIB are 100% self-contained @loader_path references.
    for binary in _iter_macos_macho_binaries(site_packages):
        if binary.suffix != ".dylib":
            continue
        install_id = _otool_install_id(binary)
        if install_id and _is_external_macos_dep(install_id):
            binary.chmod(binary.stat().st_mode | stat.S_IWUSR | stat.S_IRUSR | stat.S_IXUSR)
            subprocess.run(
                ["install_name_tool", "-id", f"@loader_path/{binary.name}", str(binary)],
                check=True,
            )
            _codesign_macos_adhoc(binary)

    # Verify whether any external references remain; if so, relink via otool/install_name_tool/codesign
    remaining = [
        binary
        for binary in _iter_macos_macho_binaries(site_packages)
        if any(_is_external_macos_dep(d) for d in _otool_dependencies(binary))
    ]
    if remaining:
        print(
            f"[native-macos] Running recursive otool/install_name_tool relinker for {len(remaining)} binary(ies)...",
            flush=True,
        )
        _relink_macos_dylibs_fallback(site_packages, runtime_dir)


def _is_linux_excluded_lib(soname: str, resolved_name: str) -> bool:
    for name in (soname, resolved_name):
        for prefix in LINUX_EXCLUDED_LIB_PREFIXES:
            if name.startswith(prefix):
                return True
    return False


def _parse_ldd_output(stdout: str) -> list[tuple[str, Path | None]]:
    entries: list[tuple[str, Path | None]] = []
    for line in stdout.splitlines():
        stripped = line.strip()
        if not stripped or "=>" not in stripped:
            continue
        soname, rhs = (part.strip() for part in stripped.split("=>", 1))
        if not soname:
            continue
        if rhs.startswith("not found"):
            entries.append((soname, None))
            continue
        lib_token = rhs.split()[0]
        if lib_token.startswith("/"):
            entries.append((soname, Path(lib_token)))
    return entries


def _iter_linux_shared_objects(root: Path) -> list[Path]:
    if not root.is_dir():
        return []
    sos: list[Path] = []
    for path in root.rglob("*"):
        if not path.is_file() or path.is_symlink():
            continue
        name = path.name
        if name.endswith(".so") or ".so." in name:
            sos.append(path)
    return sorted(sos)


def _bundle_linux_native_libs(runtime_dir: Path) -> None:
    site_packages = _get_site_packages_dir(runtime_dir)
    if not site_packages.is_dir():
        return

    runtime_resolved = runtime_dir.resolve()
    lib_out_dir = runtime_dir / "lib"
    lib_out_dir.mkdir(parents=True, exist_ok=True)

    bundled: dict[str, Path] = {}
    for so_file in _iter_linux_shared_objects(site_packages):
        res = subprocess.run(["ldd", str(so_file)], capture_output=True, text=True, check=False)
        if res.returncode != 0:
            continue
        for soname, lib_path in _parse_ldd_output(res.stdout):
            if lib_path is None or not lib_path.is_file():
                continue
            resolved_lib = lib_path.resolve()
            # Skip libraries already inside the portable runtime (e.g. libpython or *.libs)
            if str(resolved_lib).startswith(str(runtime_resolved)):
                continue
            if _is_linux_excluded_lib(soname, resolved_lib.name):
                continue
            if soname not in bundled:
                dst = lib_out_dir / soname
                shutil.copy2(resolved_lib, dst)
                dst.chmod(0o755)
                bundled[soname] = dst

    print(f"[native-linux] Bundled {len(bundled)} shared library(ies) into {lib_out_dir}", flush=True)


def bundle_native_libraries(runtime_dir: Path) -> None:
    sys_name = platform.system().lower()
    if sys_name == "darwin":
        _bundle_macos_native_libs(runtime_dir)
    elif sys_name == "linux":
        _bundle_linux_native_libs(runtime_dir)


def _assert_macos_relocatable(runtime_dir: Path) -> None:
    binaries = _iter_macos_macho_binaries(runtime_dir / "python")
    ffmpeg_bin = runtime_dir / "ffmpeg" / "bin"
    for tool_name in ("ffmpeg", "ffprobe"):
        tool_path = ffmpeg_bin / tool_name
        if tool_path.is_file():
            binaries.append(tool_path)

    violations: list[str] = []
    for binary in binaries:
        for dep in _otool_dependencies(binary):
            if _is_external_macos_dep(dep):
                violations.append(f"  - {binary.relative_to(runtime_dir)} -> {dep}")

    if violations:
        details = "\n".join(violations)
        raise RuntimeError(
            "Non-relocatable macOS library references detected after bundling:\n" + details
        )
    print(
        f"[smoke] macOS relocatability verified: 0 Homebrew/local dylib refs across {len(binaries)} binaries",
        flush=True,
    )


def _assert_linux_relocatable(runtime_dir: Path, ld_library_path: str) -> None:
    site_packages = _get_site_packages_dir(runtime_dir)
    runtime_resolved = runtime_dir.resolve()
    env = os.environ.copy()
    env["LD_LIBRARY_PATH"] = ld_library_path

    checked = 0
    violations: list[str] = []
    for pkg_name in ("cairo", "manimpango"):
        pkg_dir = site_packages / pkg_name
        for so_file in _iter_linux_shared_objects(pkg_dir):
            checked += 1
            res = subprocess.run(["ldd", str(so_file)], env=env, capture_output=True, text=True, check=False)
            if res.returncode != 0:
                violations.append(f"  - ldd failed on {so_file.relative_to(runtime_dir)}")
                continue
            for soname, lib_path in _parse_ldd_output(res.stdout):
                if _is_linux_excluded_lib(soname, lib_path.name if lib_path else soname):
                    continue
                if lib_path is None:
                    violations.append(f"  - {so_file.relative_to(runtime_dir)} -> {soname} (not found)")
                    continue
                if not str(lib_path.resolve()).startswith(str(runtime_resolved)):
                    violations.append(f"  - {so_file.relative_to(runtime_dir)} -> {soname} ({lib_path})")

    if violations:
        details = "\n".join(violations)
        raise RuntimeError(
            "Non-relocatable Linux shared library references detected with LD_LIBRARY_PATH:\n" + details
        )
    print(
        f"[smoke] Linux relocatability verified: {checked} cairo/manimpango extension(s) resolve inside runtime/lib",
        flush=True,
    )


def run_smoke_test(runtime_dir: Path) -> None:
    portable_python = get_portable_python_exe(runtime_dir)
    ffmpeg_bin = runtime_dir / "ffmpeg" / "bin"
    backend_dir = runtime_dir / "backend"
    sys_name = platform.system().lower()

    if sys_name == "darwin":
        _assert_macos_relocatable(runtime_dir)

    # Strip PATH down to only bundled directories (+ minimal OS system dir on Windows)
    minimal_paths = [str(ffmpeg_bin), str(portable_python.parent)]
    if os.name == "nt":
        system_root = os.environ.get("SystemRoot", r"C:\Windows")
        minimal_paths.append(str(Path(system_root) / "System32"))
    else:
        minimal_paths.extend(["/usr/bin", "/bin"])

    env: dict[str, str] = {
        "PATH": os.pathsep.join(minimal_paths),
        "PYTHONPATH": str(backend_dir),
        "PYTHONNOUSERSITE": "1",
        "PYTHONUTF8": "1",
        "MANIM_STAGE_RESOURCE_DIR": str(runtime_dir.parent),
        "MANIM_STAGE_FFMPEG_DIR": str(ffmpeg_bin),
    }
    if sys_name == "linux":
        runtime_lib_dir = runtime_dir / "lib"
        if runtime_lib_dir.is_dir():
            env["LD_LIBRARY_PATH"] = str(runtime_lib_dir)
            _assert_linux_relocatable(runtime_dir, env["LD_LIBRARY_PATH"])

    for key in ("SYSTEMROOT", "WINDIR", "TEMP", "TMP", "HOME", "USERPROFILE", "LOCALAPPDATA", "APPDATA"):
        if key in os.environ:
            env[key] = os.environ[key]

    code = (
        "import shutil, cairo, manimpango, manim, fastapi, uvicorn, pydantic, psutil, app.main, app.cli; "
        "ff = shutil.which('ffmpeg'); fp = shutil.which('ffprobe'); "
        "assert ff and fp, f'Missing ffmpeg/ffprobe in stripped PATH: {ff}, {fp}'; "
        "print('OK', manim.__version__, ff)"
    )
    print("[smoke] Verifying isolated portable runtime with stripped PATH...")
    res = subprocess.run(
        [str(portable_python), "-c", code],
        cwd=str(backend_dir),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        print("STDOUT:", res.stdout)
        print("STDERR:", res.stderr)
        raise RuntimeError(f"Portable runtime smoke test failed (exit {res.returncode})")
    print(f"[smoke] Passed: {res.stdout.strip()}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build portable Python 3.12 + Manim CE + FFmpeg runtime.")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR, help=f"Output runtime dir (default: {DEFAULT_OUT_DIR})")
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE_DIR, help=f"Download cache dir (default: {DEFAULT_CACHE_DIR})")
    parser.add_argument("--python-archive", type=Path, default=None, help="Optional pre-downloaded python-build-standalone tar.gz")
    parser.add_argument("--download-python", action="store_true", help="Always download python-build-standalone tar.gz instead of reusing local uv standalone cache")
    parser.add_argument("--ffmpeg-dir", type=Path, default=None, help="Optional directory containing ffmpeg and ffprobe binaries")
    parser.add_argument("--download-ffmpeg", action="store_true", help="Always download static ffmpeg instead of copying local system binaries")
    parser.add_argument("--skip-prune", action="store_true", help="Skip pruning bytecode/tests/headers")
    args = parser.parse_args()

    out_dir = args.out_dir.resolve()
    cache_dir = args.cache_dir.resolve()
    triple = detect_target_triple()

    print(f"[build] Target triple : {triple}", flush=True)
    print(f"[build] Output dir    : {out_dir}", flush=True)
    print(f"[build] Cache dir     : {cache_dir}", flush=True)

    # Clean output directory completely so no stale files survive across builds
    if out_dir.exists():
        print(f"[clean] Removing existing {out_dir}...", flush=True)
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Fetch & extract standalone Python 3.12 (reuses local Astral uv cache when available)
    portable_python = prepare_python_standalone(
        out_dir, cache_dir, triple, args.python_archive, args.download_python
    )
    print(f"[python] Ready: {portable_python}", flush=True)

    # 2. Install backend dependencies (FastAPI, Uvicorn, Pydantic, Manim CE, psutil)
    deps = read_backend_dependencies()
    install_dependencies(portable_python, deps)

    # 3. Copy backend/app into runtime/backend/app
    copy_backend_app(out_dir)

    # 4. Bundle ffmpeg + ffprobe
    bundle_ffmpeg(out_dir, cache_dir, args.ffmpeg_dir, args.download_ffmpeg)

    # 5. Prune bloat
    if not args.skip_prune:
        prune_runtime(out_dir)

    # 6. Bundle & relink platform-specific native libraries (macOS dylibs / Linux runtime/lib)
    bundle_native_libraries(out_dir)

    # 7. Smoke test in isolated stripped PATH (+ native library relocatability assertions)
    run_smoke_test(out_dir)

    total_mb = dir_size_bytes(out_dir) / (1024 * 1024)
    print(f"[done] Portable runtime built at {out_dir} ({total_mb:.1f} MB uncompressed)")


if __name__ == "__main__":
    main()
