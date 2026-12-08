"""On-demand silent TinyTeX math engine installer service for ManimStage."""

from __future__ import annotations

import os
import platform
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import urllib.error
import urllib.request
import zipfile
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

from app.config import (
    APP_VERSION,
    build_subprocess_env,
    discover_managed_tinytex_bin_dirs,
    resolve_tinytex_dir,
)
from app.i18n import DEFAULT_LANG, Lang, tr
from app.models.env import TinyTexState, TinyTexStatusResponse
from app.services.env_doctor import EnvDoctor

try:
    import psutil  # type: ignore[import-untyped]
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore[assignment]

TINYTEX_RELEASE_BASE = "https://github.com/rstudio/tinytex-releases/releases/latest/download"

MANIM_LATEX_PACKAGES: tuple[str, ...] = (
    "standalone",
    "preview",
    "doublestroke",
    "relsize",
    "fundus-calligra",
    "wasysym",
    "physics",
    "dvisvgm",
    "rsfs",
    "wasy",
    "cm-super",
    "babel-english",
    "amsmath",
    "amssymb",
)

_DOWNLOAD_CHUNK_BYTES = 64 * 1024
_DOWNLOAD_TIMEOUT_SECONDS = 30.0
_TLMGR_TIMEOUT_SECONDS = 600.0
_ACTIVE_STATES = frozenset({"downloading", "extracting", "configuring"})


class _InstallCancelled(Exception):
    """Internal control-flow signal when a user cancels an active TinyTeX installation."""


@dataclass(slots=True)
class _InstallerState:
    state: TinyTexState = "idle"
    progress: int = 0
    stage_en: str = "Idle"
    stage_zh: str = "未安装"
    message_en: str = "TinyTeX math engine is not installed yet."
    message_zh: str = "尚未安装 TinyTeX 数学公式组件。"
    error_en: str | None = None
    error_zh: str | None = None


def resolve_tinytex_download_url(platform_name: str | None = None) -> str:
    """Resolve the official TinyTeX-1 prebuilt archive URL for the current platform."""
    override = os.environ.get("MANIM_STAGE_TINYTEX_URL", "").strip()
    if override:
        return override

    os_name = (platform_name or platform.system()).strip().lower()
    if os_name in ("windows", "win32", "nt"):
        return f"{TINYTEX_RELEASE_BASE}/TinyTeX-1.zip"
    if os_name in ("darwin", "macos"):
        return f"{TINYTEX_RELEASE_BASE}/TinyTeX-1.tgz"
    return f"{TINYTEX_RELEASE_BASE}/TinyTeX-1.tar.gz"


def _validate_archive_member_path(member_name: str, dest_root: Path) -> Path:
    """Ensure an archive member extracts strictly inside dest_root (zip-slip/tar-slip defense)."""
    if not member_name or "\x00" in member_name:
        raise ValueError(f"Unsafe archive entry path: {member_name!r}")

    normalized = member_name.replace("\\", "/")
    if normalized.startswith("/") or (len(normalized) >= 2 and normalized[1] == ":"):
        raise ValueError(f"Absolute path not allowed in archive: {member_name!r}")

    parts = [p for p in normalized.split("/") if p and p != "."]
    if any(p == ".." for p in parts):
        raise ValueError(f"Path traversal not allowed in archive: {member_name!r}")

    target = (dest_root.joinpath(*parts) if parts else dest_root).resolve()
    if not target.is_relative_to(dest_root):
        raise ValueError(f"Archive entry escapes target directory: {member_name!r}")
    return target


def safe_extract_zip(
    archive_path: Path,
    dest_dir: Path,
    cancel_event: threading.Event | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> None:
    """Safely extract a .zip archive into dest_dir while preventing zip-slip attacks."""
    dest_root = dest_dir.resolve()
    dest_root.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(archive_path, "r") as zf:
        members = zf.infolist()
        total = max(len(members), 1)
        for idx, info in enumerate(members, start=1):
            if cancel_event is not None and cancel_event.is_set():
                raise _InstallCancelled()

            target = _validate_archive_member_path(info.filename, dest_root)
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info, "r") as src, target.open("wb") as dst:
                    shutil.copyfileobj(src, dst, length=_DOWNLOAD_CHUNK_BYTES)
                unix_mode = (info.external_attr >> 16) & 0o777
                if os.name != "nt" and unix_mode:
                    try:
                        os.chmod(target, unix_mode)
                    except OSError:
                        pass

            if on_progress is not None and (idx == total or idx % 25 == 0):
                on_progress(idx, total)


def safe_extract_tar(
    archive_path: Path,
    dest_dir: Path,
    cancel_event: threading.Event | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> None:
    """Safely extract a .tgz / .tar.gz archive into dest_dir while preventing tar-slip attacks."""
    dest_root = dest_dir.resolve()
    dest_root.mkdir(parents=True, exist_ok=True)

    with tarfile.open(archive_path, "r:*") as tf:
        members = tf.getmembers()
        total = max(len(members), 1)
        for idx, member in enumerate(members, start=1):
            if cancel_event is not None and cancel_event.is_set():
                raise _InstallCancelled()

            if member.isdev() or member.isfifo():
                raise ValueError(f"Special device entry not allowed in archive: {member.name!r}")

            target = _validate_archive_member_path(member.name, dest_root)
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            elif member.isfile():
                target.parent.mkdir(parents=True, exist_ok=True)
                extracted = tf.extractfile(member)
                if extracted is not None:
                    with extracted, target.open("wb") as dst:
                        shutil.copyfileobj(extracted, dst, length=_DOWNLOAD_CHUNK_BYTES)
                if os.name != "nt" and member.mode:
                    try:
                        os.chmod(target, member.mode & 0o777)
                    except OSError:
                        pass
            elif member.issym():
                link_target = (target.parent / member.linkname).resolve()
                if not link_target.is_relative_to(dest_root):
                    raise ValueError(f"Unsafe symlink in archive: {member.name!r} -> {member.linkname!r}")
                target.parent.mkdir(parents=True, exist_ok=True)
                if target.exists() or target.is_symlink():
                    target.unlink()
                os.symlink(member.linkname, target)
            elif member.islnk():
                link_target = _validate_archive_member_path(member.linkname, dest_root)
                target.parent.mkdir(parents=True, exist_ok=True)
                if target.exists() or target.is_symlink():
                    target.unlink()
                os.link(link_target, target)

            if on_progress is not None and (idx == total or idx % 25 == 0):
                on_progress(idx, total)


def _default_download_file(
    url: str,
    dest_path: Path,
    cancel_event: threading.Event,
    on_progress: Callable[[int, int | None], None],
) -> None:
    """Download a file via stdlib urllib with streaming progress and cooperative cancellation."""
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": f"ManimStage/{APP_VERSION}",
            "Accept": "*/*",
        },
    )
    with urllib.request.urlopen(req, timeout=_DOWNLOAD_TIMEOUT_SECONDS) as resp:
        total_header = resp.headers.get("Content-Length")
        total_bytes = int(total_header) if total_header and total_header.isdigit() else None
        downloaded = 0
        with dest_path.open("wb") as out:
            while True:
                if cancel_event.is_set():
                    raise _InstallCancelled()
                chunk = resp.read(_DOWNLOAD_CHUNK_BYTES)
                if not chunk:
                    break
                out.write(chunk)
                downloaded += len(chunk)
                on_progress(downloaded, total_bytes)


def _default_popen(cmd: list[str], env: dict[str, str]) -> subprocess.Popen[str]:
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    return subprocess.Popen(
        cmd,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        creationflags=creationflags,
    )


def _terminate_process_tree(proc: Any) -> None:
    """Best-effort terminate a running tlmgr process and any child processes."""
    try:
        if proc.poll() is not None:
            return
    except Exception:
        return

    pid = getattr(proc, "pid", None)
    if psutil is not None and isinstance(pid, int):
        try:
            parent = psutil.Process(pid)
            children = parent.children(recursive=True)
            for child in children:
                try:
                    child.terminate()
                except Exception:
                    pass
            parent.terminate()
            _, alive = psutil.wait_procs([*children, parent], timeout=3.0)
            for item in alive:
                try:
                    item.kill()
                except Exception:
                    pass
            return
        except Exception:
            pass

    if sys.platform == "win32" and isinstance(pid, int):
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(pid)],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=5.0,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                check=False,
            )
            return
        except Exception:
            pass

    try:
        proc.terminate()
        proc.wait(timeout=3.0)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


def _find_tool_in_tinytex(install_dir: Path, names: tuple[str, ...]) -> Path | None:
    """Find an executable inside managed TinyTeX bin directories."""
    for bin_dir in discover_managed_tinytex_bin_dirs(install_dir):
        base = Path(bin_dir)
        for name in names:
            candidate = base / name
            if candidate.is_file():
                return candidate
    return None


def _unwrap_extracted_root(staging_dir: Path) -> Path:
    """Unwrap a single top-level TinyTeX/.TinyTeX folder if the archive nested everything inside it."""
    if (staging_dir / "bin").is_dir():
        return staging_dir
    entries = [p for p in staging_dir.iterdir() if p.name != "__MACOSX"]
    if len(entries) == 1 and entries[0].is_dir():
        return entries[0]
    for preferred in ("TinyTeX", ".TinyTeX"):
        candidate = staging_dir / preferred
        if candidate.is_dir():
            return candidate
    return staging_dir


class TinyTexInstaller:
    """Thread-safe background TinyTeX installer with smooth progress, cancel, and bilingual copy."""

    def __init__(
        self,
        install_dir_provider: Callable[[], Path] = resolve_tinytex_dir,
        env_doctor: EnvDoctor | None = None,
        platform_name: str | None = None,
        download_fn: Callable[
            [str, Path, threading.Event, Callable[[int, int | None], None]],
            None,
        ]
        | None = None,
        popen_factory: Callable[[list[str], dict[str, str]], Any] | None = None,
    ) -> None:
        self._install_dir_provider = install_dir_provider
        self._env_doctor = env_doctor
        self._platform_name = platform_name or platform.system()
        self._download_fn = download_fn or _default_download_file
        self._popen_factory = popen_factory or _default_popen

        self._lock = threading.Lock()
        self._state = _InstallerState()
        self._run_id = 0
        self._cancel_event = threading.Event()
        self._active_proc: Any | None = None
        self._worker_thread: threading.Thread | None = None

    def get_install_dir(self) -> Path:
        return self._install_dir_provider().resolve()

    def is_installed(self, install_dir: Path | None = None) -> bool:
        root = (install_dir or self.get_install_dir()).resolve()
        has_pdflatex = _find_tool_in_tinytex(root, ("pdflatex.exe", "pdflatex")) is not None
        has_dvisvgm = _find_tool_in_tinytex(root, ("dvisvgm.exe", "dvisvgm")) is not None
        return has_pdflatex and has_dvisvgm

    def get_status(self, lang: Lang = DEFAULT_LANG) -> TinyTexStatusResponse:
        install_dir = self.get_install_dir()
        installed_on_disk = self.is_installed(install_dir)

        with self._lock:
            snap = _InstallerState(
                state=self._state.state,
                progress=self._state.progress,
                stage_en=self._state.stage_en,
                stage_zh=self._state.stage_zh,
                message_en=self._state.message_en,
                message_zh=self._state.message_zh,
                error_en=self._state.error_en,
                error_zh=self._state.error_zh,
            )

        if snap.state == "idle" and installed_on_disk:
            return TinyTexStatusResponse(
                state="installed",
                progress=100,
                stage=tr(lang, "Installed", "已安装"),
                message=tr(
                    lang,
                    "TinyTeX math engine is installed and ready.",
                    "TinyTeX 数学公式组件已安装就绪。",
                ),
                installDir=str(install_dir),
                installed=True,
                error=None,
            )

        if snap.state == "installed" and not installed_on_disk:
            return TinyTexStatusResponse(
                state="idle",
                progress=0,
                stage=tr(lang, "Idle", "未安装"),
                message=tr(
                    lang,
                    "TinyTeX math engine is not installed yet.",
                    "尚未安装 TinyTeX 数学公式组件。",
                ),
                installDir=str(install_dir),
                installed=False,
                error=None,
            )

        error_text: str | None = None
        if snap.error_en is not None or snap.error_zh is not None:
            error_text = tr(lang, snap.error_en or "", snap.error_zh or snap.error_en or "")

        return TinyTexStatusResponse(
            state=snap.state,
            progress=max(0, min(100, snap.progress)),
            stage=tr(lang, snap.stage_en, snap.stage_zh),
            message=tr(lang, snap.message_en, snap.message_zh),
            installDir=str(install_dir),
            installed=installed_on_disk or snap.state == "installed",
            error=error_text,
        )

    def start_install(self, lang: Lang = DEFAULT_LANG) -> TinyTexStatusResponse:
        install_dir = self.get_install_dir()

        with self._lock:
            if self._state.state in _ACTIVE_STATES:
                pass
            elif self.is_installed(install_dir):
                self._state = _InstallerState(
                    state="installed",
                    progress=100,
                    stage_en="Installed",
                    stage_zh="安装完成",
                    message_en="TinyTeX math engine is already installed and ready.",
                    message_zh="TinyTeX 数学公式组件已安装就绪。",
                )
                self._invalidate_env_cache()
            else:
                self._run_id += 1
                run_id = self._run_id
                cancel_event = threading.Event()
                self._cancel_event = cancel_event
                self._state = _InstallerState(
                    state="downloading",
                    progress=2,
                    stage_en="Downloading",
                    stage_zh="正在下载",
                    message_en="Connecting to TinyTeX release server...",
                    message_zh="正在连接 TinyTeX 官方下载源…",
                )
                worker = threading.Thread(
                    target=self._run_install,
                    args=(run_id, install_dir, cancel_event),
                    name=f"manim-stage-tinytex-{run_id}",
                    daemon=True,
                )
                self._worker_thread = worker
                worker.start()

        return self.get_status(lang)

    def cancel_install(self, lang: Lang = DEFAULT_LANG) -> TinyTexStatusResponse:
        with self._lock:
            was_active = self._state.state in _ACTIVE_STATES
            self._cancel_event.set()
            proc = self._active_proc
            if was_active:
                self._run_id += 1
                self._state = _InstallerState(
                    state="idle",
                    progress=0,
                    stage_en="Cancelled",
                    stage_zh="已取消",
                    message_en="TinyTeX installation was cancelled.",
                    message_zh="已取消 TinyTeX 数学公式组件安装。",
                )

        if proc is not None:
            _terminate_process_tree(proc)

        return self.get_status(lang)

    def shutdown(self) -> None:
        """Cancel any active install and terminate child processes during app shutdown."""
        self.cancel_install(DEFAULT_LANG)

    def _invalidate_env_cache(self) -> None:
        if self._env_doctor is not None and hasattr(self._env_doctor, "clear_cache"):
            try:
                self._env_doctor.clear_cache()
            except Exception:
                pass

    def _update_state(
        self,
        run_id: int,
        *,
        state: TinyTexState,
        progress: int,
        stage_en: str,
        stage_zh: str,
        message_en: str,
        message_zh: str,
        error_en: str | None = None,
        error_zh: str | None = None,
    ) -> None:
        with self._lock:
            if run_id != self._run_id:
                return
            self._state = _InstallerState(
                state=state,
                progress=max(0, min(100, progress)),
                stage_en=stage_en,
                stage_zh=stage_zh,
                message_en=message_en,
                message_zh=message_zh,
                error_en=error_en,
                error_zh=error_zh,
            )

    def _run_install(
        self,
        run_id: int,
        install_dir: Path,
        cancel_event: threading.Event,
    ) -> None:
        url = resolve_tinytex_download_url(self._platform_name)
        archive_name = Path(url.split("?")[0]).name or "TinyTeX-1.zip"

        try:
            install_dir.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(
                prefix=".tinytex-install-",
                dir=str(install_dir.parent),
            ) as tmp_str:
                tmp_root = Path(tmp_str)
                archive_path = tmp_root / archive_name
                staging_dir = tmp_root / "extracted"

                # Stage 1: Download archive (progress 5..55)
                self._update_state(
                    run_id,
                    state="downloading",
                    progress=5,
                    stage_en="Downloading",
                    stage_zh="正在下载",
                    message_en=f"Downloading {archive_name}...",
                    message_zh=f"正在下载 {archive_name}…",
                )

                last_pct = 5

                def _on_download_progress(downloaded: int, total: int | None) -> None:
                    nonlocal last_pct
                    if total and total > 0:
                        pct = 5 + int(50 * min(downloaded / total, 1.0))
                        dl_mb = downloaded / (1024 * 1024)
                        tot_mb = total / (1024 * 1024)
                        msg_en = f"Downloading TinyTeX ({dl_mb:.1f} / {tot_mb:.1f} MB)..."
                        msg_zh = f"正在下载 TinyTeX（{dl_mb:.1f} / {tot_mb:.1f} MB）…"
                    else:
                        dl_mb = downloaded / (1024 * 1024)
                        pct = min(50, 5 + int(dl_mb * 0.5))
                        msg_en = f"Downloading TinyTeX ({dl_mb:.1f} MB)..."
                        msg_zh = f"正在下载 TinyTeX（{dl_mb:.1f} MB）…"
                    if pct > last_pct or downloaded == total:
                        last_pct = pct
                        self._update_state(
                            run_id,
                            state="downloading",
                            progress=pct,
                            stage_en="Downloading",
                            stage_zh="正在下载",
                            message_en=msg_en,
                            message_zh=msg_zh,
                        )

                self._download_fn(url, archive_path, cancel_event, _on_download_progress)
                if cancel_event.is_set():
                    raise _InstallCancelled()

                # Stage 2: Safe extraction (progress 55..75)
                self._update_state(
                    run_id,
                    state="extracting",
                    progress=56,
                    stage_en="Extracting",
                    stage_zh="正在解压",
                    message_en="Extracting TinyTeX math engine files...",
                    message_zh="正在安全解压 TinyTeX 文件…",
                )

                def _on_extract_progress(done: int, total: int) -> None:
                    pct = 56 + int(17 * min(done / max(total, 1), 1.0))
                    self._update_state(
                        run_id,
                        state="extracting",
                        progress=pct,
                        stage_en="Extracting",
                        stage_zh="正在解压",
                        message_en=f"Extracting TinyTeX files ({done}/{total})...",
                        message_zh=f"正在解压 TinyTeX 文件（{done}/{total}）…",
                    )

                lower_name = archive_path.name.lower()
                if lower_name.endswith(".zip"):
                    safe_extract_zip(archive_path, staging_dir, cancel_event, _on_extract_progress)
                else:
                    safe_extract_tar(archive_path, staging_dir, cancel_event, _on_extract_progress)

                if cancel_event.is_set():
                    raise _InstallCancelled()

                source_root = _unwrap_extracted_root(staging_dir)
                self._replace_install_dir(source_root, install_dir)

                # Stage 3: Configure Manim CE LaTeX packages via tlmgr (progress 75..98)
                self._update_state(
                    run_id,
                    state="configuring",
                    progress=76,
                    stage_en="Configuring packages",
                    stage_zh="正在配置宏包",
                    message_en="Installing Manim CE LaTeX packages via tlmgr...",
                    message_zh="正在通过 tlmgr 安装 Manim 所需 LaTeX 宏包…",
                )
                self._install_manim_packages(run_id, install_dir, cancel_event)

                if cancel_event.is_set():
                    raise _InstallCancelled()

                if not self.is_installed(install_dir):
                    raise RuntimeError(
                        "TinyTeX extraction finished, but pdflatex or dvisvgm was not found in the install directory."
                    )

                self._invalidate_env_cache()
                self._update_state(
                    run_id,
                    state="installed",
                    progress=100,
                    stage_en="Installed",
                    stage_zh="安装完成",
                    message_en="TinyTeX math engine is installed and ready for MathTex rendering.",
                    message_zh="TinyTeX 数学公式组件安装完成，现在可以渲染 MathTex 公式了。",
                )
        except _InstallCancelled:
            return
        except urllib.error.URLError as exc:
            if cancel_event.is_set():
                return
            reason = str(getattr(exc, "reason", exc))
            self._update_state(
                run_id,
                state="error",
                progress=0,
                stage_en="Download failed",
                stage_zh="下载失败",
                message_en=f"Failed to download TinyTeX: {reason}",
                message_zh=f"下载 TinyTeX 失败：{reason}",
                error_en=f"Network error while downloading TinyTeX: {reason}",
                error_zh=f"下载 TinyTeX 时出现网络错误：{reason}",
            )
        except Exception as exc:
            if cancel_event.is_set():
                return
            detail = str(exc) or exc.__class__.__name__
            self._update_state(
                run_id,
                state="error",
                progress=0,
                stage_en="Installation failed",
                stage_zh="安装失败",
                message_en=f"TinyTeX installation failed: {detail}",
                message_zh=f"TinyTeX 安装失败：{detail}",
                error_en=detail,
                error_zh=detail,
            )

    def _replace_install_dir(self, source_root: Path, install_dir: Path) -> None:
        backup_dir = install_dir.parent / f".{install_dir.name}.backup"
        if backup_dir.exists():
            shutil.rmtree(backup_dir, ignore_errors=True)

        moved_old = False
        if install_dir.exists():
            shutil.move(str(install_dir), str(backup_dir))
            moved_old = True

        try:
            shutil.move(str(source_root), str(install_dir))
        except Exception:
            if moved_old and backup_dir.exists() and not install_dir.exists():
                shutil.move(str(backup_dir), str(install_dir))
            raise
        finally:
            if backup_dir.exists():
                shutil.rmtree(backup_dir, ignore_errors=True)

    def _install_manim_packages(
        self,
        run_id: int,
        install_dir: Path,
        cancel_event: threading.Event,
    ) -> None:
        tlmgr_path = _find_tool_in_tinytex(
            install_dir,
            ("tlmgr.bat", "tlmgr.exe", "tlmgr"),
        )
        if tlmgr_path is None:
            raise RuntimeError(
                f"tlmgr executable not found under {install_dir}; TinyTeX archive may be incomplete."
            )

        bin_dirs = discover_managed_tinytex_bin_dirs(install_dir)
        env = build_subprocess_env()
        if bin_dirs:
            env["PATH"] = os.pathsep.join(bin_dirs) + os.pathsep + env.get("PATH", "")

        cmd = [str(tlmgr_path), "install", *MANIM_LATEX_PACKAGES]
        proc = self._popen_factory(cmd, env)
        with self._lock:
            if run_id != self._run_id or cancel_event.is_set():
                _terminate_process_tree(proc)
                raise _InstallCancelled()
            self._active_proc = proc

        tail_lines: deque[str] = deque(maxlen=20)
        progress = 78
        try:
            stdout = getattr(proc, "stdout", None)
            if stdout is not None:
                for raw_line in stdout:
                    if cancel_event.is_set():
                        _terminate_process_tree(proc)
                        raise _InstallCancelled()
                    line = raw_line.strip()
                    if line:
                        tail_lines.append(line)
                        if progress < 96:
                            progress = min(96, progress + 1)
                        self._update_state(
                            run_id,
                            state="configuring",
                            progress=progress,
                            stage_en="Configuring packages",
                            stage_zh="正在配置宏包",
                            message_en=f"Configuring LaTeX packages: {line[:120]}",
                            message_zh=f"正在配置 LaTeX 宏包：{line[:120]}",
                        )

            rc = proc.wait(timeout=_TLMGR_TIMEOUT_SECONDS)
            if cancel_event.is_set():
                raise _InstallCancelled()
            if rc != 0:
                tail = " | ".join(tail_lines) if tail_lines else f"exit code {rc}"
                raise RuntimeError(f"tlmgr failed (exit {rc}): {tail}")
        finally:
            with self._lock:
                if self._active_proc is proc:
                    self._active_proc = None
