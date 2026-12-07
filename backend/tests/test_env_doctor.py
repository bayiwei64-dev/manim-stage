"""Tests for EnvDoctor dependency probing, MiKTeX check, and graceful degradation flags."""

from __future__ import annotations

import json
from pathlib import Path

from app.config import WorkDirs, ensure_work_dirs
from app.services.env_doctor import EnvDoctor


def _make_probe_stub(
    manim_payload: dict | None = None,
    ffmpeg_ok: bool = True,
    latex_ok: bool = True,
    dvisvgm_ok: bool = True,
    miktex_value: str | None = "1",
):
    def _run_probe(cmd: list[str], _env: dict[str, str], _timeout: float) -> tuple[int, str, str]:
        exe = Path(cmd[0]).name.lower()
        if len(cmd) >= 2 and cmd[1] == "-c":
            if manim_payload is None:
                return 1, "", "ModuleNotFoundError: No module named 'manim'"
            return 0, "MANIM_STUDIO_PROBE::" + json.dumps(manim_payload), ""
        if "ffmpeg" in exe:
            if ffmpeg_ok:
                return 0, "ffmpeg version 7.1-full_build-www.gyan.dev Copyright (c) 2000-2024", ""
            return 1, "", "ffmpeg failed"
        if "pdflatex" in exe:
            if latex_ok:
                return 0, "MiKTeX-pdfTeX 4.20 (MiKTeX 24.4)", ""
            return 1, "", "pdflatex failed"
        if "dvisvgm" in exe:
            if dvisvgm_ok:
                return 0, "dvisvgm 3.2.2", ""
            return 1, "", "dvisvgm failed"
        if "initexmf" in exe:
            if miktex_value is None:
                return 1, "", "initexmf error"
            return 0, f"{miktex_value}\n", ""
        return 127, "", "not found"

    return _run_probe


def test_env_doctor_all_tools_ready(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_ok")
    which_map = {
        "ffmpeg": r"C:\tools\ffmpeg.exe",
        "ffprobe": r"C:\tools\ffprobe.exe",
        "pdflatex": r"C:\miktex\pdflatex.exe",
        "dvisvgm": r"C:\miktex\dvisvgm.exe",
        "initexmf": r"C:\miktex\initexmf.exe",
    }
    doctor = EnvDoctor(
        work_dirs_provider=lambda: dirs,
        run_probe=_make_probe_stub(
            manim_payload={
                "manim": "0.19.0",
                "file": r"C:\venv\manim\__init__.py",
                "cairo": True,
                "manimpango": True,
                "errors": [],
            },
            miktex_value="1",
        ),
        which_fn=lambda cmd, _path: which_map.get(cmd),
        platform_name="Windows",
    )

    res = doctor.check(refresh=True)
    assert res.readyForBasic is True
    assert res.readyForLatex is True
    assert res.workDirAsciiOk is True
    assert res.platform == "Windows"
    assert res.tools.manim.status == "ok"
    assert res.tools.manim.version == "0.19.0"
    assert res.tools.ffmpeg.status == "ok"
    assert res.tools.latex.status == "ok"
    assert res.tools.dvisvgm.status == "ok"
    assert res.tools.miktexAutoInstall.status == "ok"
    assert res.tools.miktexAutoInstall.fixCommand is None


def test_env_doctor_basic_ready_without_latex(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_basic")
    which_map = {
        "ffmpeg": r"C:\tools\ffmpeg.exe",
        "ffprobe": r"C:\tools\ffprobe.exe",
    }
    doctor = EnvDoctor(
        work_dirs_provider=lambda: dirs,
        run_probe=_make_probe_stub(
            manim_payload={
                "manim": "0.19.0",
                "file": r"C:\venv\manim\__init__.py",
                "cairo": True,
                "manimpango": True,
                "errors": [],
            },
        ),
        which_fn=lambda cmd, _path: which_map.get(cmd),
        platform_name="Windows",
    )

    res = doctor.check(refresh=True)
    assert res.readyForBasic is True
    assert res.readyForLatex is False
    assert res.tools.latex.status == "missing"
    assert res.tools.latex.fixCommand is not None
    assert "MiKTeX" in res.tools.latex.fixCommand
    assert res.tools.dvisvgm.status == "missing"
    assert res.tools.miktexAutoInstall.status == "na"


def test_env_doctor_miktex_interactive_mode_warns(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_warn")
    which_map = {
        "ffmpeg": r"C:\tools\ffmpeg.exe",
        "ffprobe": r"C:\tools\ffprobe.exe",
        "pdflatex": r"C:\miktex\pdflatex.exe",
        "dvisvgm": r"C:\miktex\dvisvgm.exe",
        "initexmf": r"C:\miktex\initexmf.exe",
    }
    doctor = EnvDoctor(
        work_dirs_provider=lambda: dirs,
        run_probe=_make_probe_stub(
            manim_payload={
                "manim": "0.19.0",
                "file": r"C:\venv\manim\__init__.py",
                "cairo": True,
                "manimpango": True,
                "errors": [],
            },
            miktex_value="2",
        ),
        which_fn=lambda cmd, _path: which_map.get(cmd),
        platform_name="Windows",
    )

    res = doctor.check(refresh=True)
    assert res.tools.miktexAutoInstall.status == "warning"
    assert res.tools.miktexAutoInstall.fixCommand == "initexmf --set-config-value [MPM]AutoInstall=1"


def test_env_doctor_non_ascii_workdir_blocks_latex(tmp_path: Path) -> None:
    non_ascii_root = tmp_path / "中文工作目录"
    non_ascii_root.mkdir()
    dirs = WorkDirs(
        root=non_ascii_root,
        cache_dir=non_ascii_root / "cache",
        media_dir=non_ascii_root / "media",
        jobs_dir=non_ascii_root / "jobs",
        ascii_ok=False,
    )
    which_map = {
        "ffmpeg": r"C:\tools\ffmpeg.exe",
        "ffprobe": r"C:\tools\ffprobe.exe",
        "pdflatex": r"C:\miktex\pdflatex.exe",
        "dvisvgm": r"C:\miktex\dvisvgm.exe",
    }
    doctor = EnvDoctor(
        work_dirs_provider=lambda: dirs,
        run_probe=_make_probe_stub(
            manim_payload={
                "manim": "0.19.0",
                "file": r"C:\venv\manim\__init__.py",
                "cairo": True,
                "manimpango": True,
                "errors": [],
            },
        ),
        which_fn=lambda cmd, _path: which_map.get(cmd),
        platform_name="Linux",
    )

    res = doctor.check(refresh=True)
    assert res.readyForBasic is True
    assert res.workDirAsciiOk is False
    assert res.readyForLatex is False
    assert res.tools.miktexAutoInstall.status == "na"


def test_env_doctor_caches_until_refresh(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_cache")
    calls = 0

    def _counting_which(cmd: str, _path: str | None) -> str | None:
        nonlocal calls
        if cmd == "ffmpeg":
            calls += 1
        return r"C:\tools\ffmpeg.exe" if cmd in ("ffmpeg", "ffprobe") else None

    doctor = EnvDoctor(
        work_dirs_provider=lambda: dirs,
        run_probe=_make_probe_stub(
            manim_payload={
                "manim": "0.19.0",
                "file": r"C:\venv\manim\__init__.py",
                "cairo": True,
                "manimpango": True,
                "errors": [],
            }
        ),
        which_fn=_counting_which,
        platform_name="Windows",
    )

    doctor.check(refresh=False)
    doctor.check(refresh=False)
    assert calls == 1

    doctor.check(refresh=True)
    assert calls == 2
