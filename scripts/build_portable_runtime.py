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
    for marker in portable_python.parent.rglob("EXTERNALLY-MANAGED"):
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
        res = subprocess.run(cmd, env=env)
        if res.returncode == 0:
            return
        print("[deps] uv pip install failed; falling back to python -m pip...", flush=True)

    # Fallback: ensure pip exists and install via pip --no-cache-dir
    check_pip = subprocess.run(
        [str(portable_python), "-m", "pip", "--version"],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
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
    if os.name == "nt" and path.stat().st_size < 1_000_000:
        return False
    return True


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


def run_smoke_test(runtime_dir: Path) -> None:
    portable_python = get_portable_python_exe(runtime_dir)
    ffmpeg_bin = runtime_dir / "ffmpeg" / "bin"
    backend_dir = runtime_dir / "backend"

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
    for key in ("SYSTEMROOT", "WINDIR", "TEMP", "TMP", "HOME", "USERPROFILE", "LOCALAPPDATA", "APPDATA"):
        if key in os.environ:
            env[key] = os.environ[key]

    code = (
        "import shutil, manim, fastapi, uvicorn, pydantic, psutil, app.main, app.cli; "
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

    # 6. Smoke test in isolated stripped PATH
    run_smoke_test(out_dir)

    total_mb = dir_size_bytes(out_dir) / (1024 * 1024)
    print(f"[done] Portable runtime built at {out_dir} ({total_mb:.1f} MB uncompressed)")


if __name__ == "__main__":
    main()
