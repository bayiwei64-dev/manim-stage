"""Unit and API tests for the on-demand TinyTeX installer service and endpoints."""

from __future__ import annotations

import io
import json
import os
import tarfile
import threading
import time
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import ensure_work_dirs
from app.main import create_app
from app.services.env_doctor import EnvDoctor
from app.services.tinytex_installer import (
    MANIM_LATEX_PACKAGES,
    TINYTEX_RELEASE_BASE,
    TinyTexInstaller,
    resolve_tinytex_download_url,
    safe_extract_tar,
    safe_extract_zip,
)

_WRITE_HEADERS = {"X-ManimStage-Client": "1"}


def _build_fake_tinytex_zip(dest: Path) -> None:
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("TinyTeX/bin/windows/pdflatex.exe", "fake-pdflatex")
        zf.writestr("TinyTeX/bin/windows/dvisvgm.exe", "fake-dvisvgm")
        zf.writestr("TinyTeX/bin/windows/tlmgr.bat", "@echo off\n")


class _FakePopen:
    def __init__(
        self,
        cmd: list[str],
        env: dict[str, str],
        *,
        lines: list[str] | None = None,
        returncode: int = 0,
        delay_seconds: float = 0.0,
        cancel_gate: threading.Event | None = None,
    ) -> None:
        self.cmd = cmd
        self.env = env
        self.pid = 999999
        self._returncode = returncode
        self._delay = delay_seconds
        self._cancel_gate = cancel_gate
        self._terminated = False
        self._lines = lines or [
            "tlmgr: package repository https://mirror.ctan.org/systems/texlive/tlnet",
            "[1/2] installing standalone...",
            "[2/2] installing physics...",
            "done.",
        ]
        self.stdout = self._iter_stdout()

    def _iter_stdout(self):
        for line in self._lines:
            if self._cancel_gate is not None:
                self._cancel_gate.wait(timeout=2.0)
            if self._delay > 0:
                time.sleep(self._delay)
            if self._terminated:
                break
            yield line + "\n"

    def poll(self) -> int | None:
        return self._returncode if self._terminated else None

    def wait(self, timeout: float | None = None) -> int:
        return -15 if self._terminated else self._returncode

    def terminate(self) -> None:
        self._terminated = True
        if self._cancel_gate is not None:
            self._cancel_gate.set()

    def kill(self) -> None:
        self.terminate()


def _wait_for_state(
    installer: TinyTexInstaller,
    target_states: set[str],
    timeout: float = 5.0,
) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        status = installer.get_status().model_dump()
        if status["state"] in target_states:
            return status
        time.sleep(0.02)
    return installer.get_status().model_dump()


def test_resolve_tinytex_download_url_per_platform(monkeypatch) -> None:
    monkeypatch.delenv("MANIM_STAGE_TINYTEX_URL", raising=False)
    assert (
        TINYTEX_RELEASE_BASE
        == "https://github.com/rstudio/tinytex-releases/releases/download/daily"
    )
    assert resolve_tinytex_download_url("Windows") == f"{TINYTEX_RELEASE_BASE}/TinyTeX.zip"
    assert resolve_tinytex_download_url("win32") == f"{TINYTEX_RELEASE_BASE}/TinyTeX.zip"
    assert (
        resolve_tinytex_download_url("Darwin") == f"{TINYTEX_RELEASE_BASE}/TinyTeX-1-darwin.tar.xz"
    )
    assert (
        resolve_tinytex_download_url("macos") == f"{TINYTEX_RELEASE_BASE}/TinyTeX-1-darwin.tar.xz"
    )
    assert (
        resolve_tinytex_download_url("Linux", "x86_64")
        == f"{TINYTEX_RELEASE_BASE}/TinyTeX-1-linux-x86_64.tar.xz"
    )
    assert (
        resolve_tinytex_download_url("Linux", "amd64")
        == f"{TINYTEX_RELEASE_BASE}/TinyTeX-1-linux-x86_64.tar.xz"
    )
    assert (
        resolve_tinytex_download_url("Linux", "aarch64")
        == f"{TINYTEX_RELEASE_BASE}/TinyTeX-1-linux-arm64.tar.xz"
    )
    assert (
        resolve_tinytex_download_url("Linux", "arm64")
        == f"{TINYTEX_RELEASE_BASE}/TinyTeX-1-linux-arm64.tar.xz"
    )

    monkeypatch.setenv("MANIM_STAGE_TINYTEX_URL", "https://mirror.example.com/TinyTeX-custom.zip")
    assert (
        resolve_tinytex_download_url("Windows") == "https://mirror.example.com/TinyTeX-custom.zip"
    )


def test_safe_extract_tar_supports_tar_xz(tmp_path: Path) -> None:
    archive = tmp_path / "TinyTeX-1-linux-x86_64.tar.xz"
    with tarfile.open(archive, "w:xz") as tf:
        for rel_path, content in (
            (".TinyTeX/bin/x86_64-linux/pdflatex", b"fake-pdflatex"),
            (".TinyTeX/bin/x86_64-linux/dvisvgm", b"fake-dvisvgm"),
            (".TinyTeX/bin/x86_64-linux/tlmgr", b"#!/bin/sh\n"),
        ):
            info = tarfile.TarInfo(name=rel_path)
            info.size = len(content)
            tf.addfile(info, io.BytesIO(content))

    dest = tmp_path / "xz_out"
    progress_calls: list[tuple[int, int]] = []
    safe_extract_tar(
        archive, dest, on_progress=lambda done, total: progress_calls.append((done, total))
    )

    assert (
        dest / ".TinyTeX" / "bin" / "x86_64-linux" / "pdflatex"
    ).read_bytes() == b"fake-pdflatex"
    assert (dest / ".TinyTeX" / "bin" / "x86_64-linux" / "dvisvgm").read_bytes() == b"fake-dvisvgm"
    assert (dest / ".TinyTeX" / "bin" / "x86_64-linux" / "tlmgr").is_file()
    assert progress_calls[-1] == (3, 3)

    bad_xz = tmp_path / "evil.tar.xz"
    with tarfile.open(bad_xz, "w:xz") as tf:
        info = tarfile.TarInfo(name="../escape_xz.txt")
        data = b"pwned"
        info.size = len(data)
        tf.addfile(info, io.BytesIO(data))

    with pytest.raises(ValueError):
        safe_extract_tar(bad_xz, tmp_path / "xz_evil_out")
    assert not (tmp_path / "escape_xz.txt").exists()


def test_safe_extract_rejects_zip_slip_and_tar_slip(tmp_path: Path) -> None:
    bad_zip = tmp_path / "evil.zip"
    with zipfile.ZipFile(bad_zip, "w") as zf:
        zf.writestr("../escape.txt", "pwned")

    with pytest.raises(ValueError):
        safe_extract_zip(bad_zip, tmp_path / "zip_out")
    assert not (tmp_path / "escape.txt").exists()

    bad_tar = tmp_path / "evil.tar.gz"
    with tarfile.open(bad_tar, "w:gz") as tf:
        info = tarfile.TarInfo(name="../../escape_tar.txt")
        data = b"pwned"
        info.size = len(data)
        tf.addfile(info, io.BytesIO(data))

    with pytest.raises(ValueError):
        safe_extract_tar(bad_tar, tmp_path / "tar_out")
    assert not (tmp_path / "escape_tar.txt").exists()


def test_tinytex_install_api_success_and_env_doctor_refresh(monkeypatch, tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_tt")
    tinytex_dir = tmp_path / "managed_tinytex"
    monkeypatch.setenv("MANIM_STAGE_TINYTEX_DIR", str(tinytex_dir))

    # Hermetic which_fn: only discovers pdflatex/dvisvgm when search_path includes managed tinytex_dir
    tinytex_resolved = tinytex_dir.resolve()

    def _which_fn(cmd: str, search_path: str | None) -> str | None:
        if cmd in ("ffmpeg", "ffprobe"):
            return f"C:/fake/{cmd}.exe"
        if cmd in ("pdflatex", "dvisvgm") and search_path:
            for entry in search_path.split(os.pathsep):
                entry_path = Path(entry)
                try:
                    if not entry_path.resolve().is_relative_to(tinytex_resolved):
                        continue
                except OSError:
                    continue
                candidate = entry_path / f"{cmd}.exe"
                if candidate.is_file():
                    return str(candidate)
        return None

    def _run_probe(cmd: list[str], _env: dict[str, str], _timeout: float) -> tuple[int, str, str]:
        exe = Path(cmd[0]).name.lower()
        if len(cmd) >= 2 and cmd[1] == "-c":
            payload = {
                "manim": "0.22.1",
                "file": "C:/venv/manim/__init__.py",
                "cairo": True,
                "manimpango": True,
                "errors": [],
            }
            return 0, "MANIM_STAGE_PROBE::" + json.dumps(payload), ""
        if "ffmpeg" in exe:
            return 0, "ffmpeg version 7.1", ""
        if "pdflatex" in exe:
            return 0, "pdfTeX 3.141592653 (TeX Live 2025)", ""
        if "dvisvgm" in exe:
            return 0, "dvisvgm 3.2.2", ""
        return 127, "", "not found"

    doctor = EnvDoctor(
        work_dirs_provider=lambda: dirs,
        run_probe=_run_probe,
        which_fn=_which_fn,
        platform_name="Windows",
    )

    recorded_cmds: list[list[str]] = []

    def _fake_download(url: str, dest: Path, cancel_event: threading.Event, on_progress) -> None:
        assert url.endswith("/TinyTeX.zip")
        _build_fake_tinytex_zip(dest)
        size = dest.stat().st_size
        on_progress(size // 2, size)
        on_progress(size, size)

    def _fake_popen(cmd: list[str], env: dict[str, str]) -> _FakePopen:
        recorded_cmds.append(cmd)
        return _FakePopen(cmd, env)

    installer = TinyTexInstaller(
        install_dir_provider=lambda: tinytex_dir,
        env_doctor=doctor,
        platform_name="Windows",
        download_fn=_fake_download,
        popen_factory=_fake_popen,
    )

    app = create_app(work_dirs=dirs, env_doctor=doctor, tinytex_installer=installer)
    with TestClient(app) as client:
        # Initially not ready for LaTeX and TinyTeX is idle
        env_before = client.get("/api/env").json()
        assert env_before["readyForBasic"] is True
        assert env_before["readyForLatex"] is False

        status_en = client.get("/api/env/tinytex/status").json()
        assert status_en["state"] == "idle"
        assert status_en["installed"] is False
        assert status_en["installDir"] == str(tinytex_dir.resolve())

        status_zh = client.get(
            "/api/env/tinytex/status",
            headers={"X-ManimStage-Lang": "zh"},
        ).json()
        assert "TinyTeX" in status_zh["message"]
        assert any("\u4e00" <= ch <= "\u9fff" for ch in status_zh["message"])

        # Trigger background install
        start_res = client.post("/api/env/tinytex/install", headers=_WRITE_HEADERS)
        assert start_res.status_code == 200
        assert start_res.json()["state"] in (
            "downloading",
            "extracting",
            "configuring",
            "installed",
        )

        final = _wait_for_state(installer, {"installed", "error"}, timeout=5.0)
        assert final["state"] == "installed", f"Unexpected final state: {final}"
        assert final["progress"] == 100
        assert final["installed"] is True
        assert final["error"] is None

        # Verify tlmgr installed every required Manim CE package
        assert len(recorded_cmds) == 1
        assert recorded_cmds[0][1] == "install"
        for pkg in MANIM_LATEX_PACKAGES:
            assert pkg in recorded_cmds[0]

        # EnvDoctor cache was cleared -> /api/env?refresh=true and /api/env both report readyForLatex=True
        env_after = client.get("/api/env?refresh=true").json()
        assert env_after["readyForLatex"] is True
        assert env_after["tools"]["latex"]["status"] == "ok"
        assert env_after["tools"]["dvisvgm"]["status"] == "ok"


def test_tinytex_install_cancel_and_error_handling(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_tt_cancel")
    tinytex_dir = tmp_path / "managed_tinytex_cancel"

    download_started = threading.Event()
    allow_finish = threading.Event()

    def _slow_download(url: str, dest: Path, cancel_event: threading.Event, on_progress) -> None:
        download_started.set()
        for _ in range(100):
            if cancel_event.is_set() or allow_finish.is_set():
                return
            time.sleep(0.02)

    installer = TinyTexInstaller(
        install_dir_provider=lambda: tinytex_dir,
        platform_name="Windows",
        download_fn=_slow_download,
    )
    app = create_app(work_dirs=dirs, tinytex_installer=installer)

    with TestClient(app) as client:
        res = client.post("/api/env/tinytex/install", headers=_WRITE_HEADERS)
        assert res.status_code == 200
        assert download_started.wait(timeout=2.0)

        cancel_res = client.delete(
            "/api/env/tinytex/install",
            headers={**_WRITE_HEADERS, "X-ManimStage-Lang": "zh"},
        )
        assert cancel_res.status_code == 200
        body = cancel_res.json()
        assert body["state"] == "idle"
        assert body["progress"] == 0
        assert body["installed"] is False
        assert "取消" in body["message"]

    # Error path when download raises an exception
    def _failing_download(url: str, dest: Path, cancel_event: threading.Event, on_progress) -> None:
        raise RuntimeError("Simulated network outage")

    err_installer = TinyTexInstaller(
        install_dir_provider=lambda: tmp_path / "tinytex_err",
        platform_name="Windows",
        download_fn=_failing_download,
    )
    err_installer.start_install()
    err_status = _wait_for_state(err_installer, {"error", "installed"}, timeout=5.0)
    assert err_status["state"] == "error"
    assert err_status["installed"] is False
    assert "Simulated network outage" in (err_status["error"] or "")
