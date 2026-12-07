"""Tests for pure-ASCII workdir resolution, quality presets, and subprocess PATH helpers."""

from __future__ import annotations

import os
from pathlib import Path

from app import config


def test_resolve_work_dir_respects_env_override(monkeypatch, tmp_path: Path) -> None:
    custom = tmp_path / "custom_work"
    monkeypatch.setenv("MANIM_STUDIO_WORKDIR", str(custom))

    resolved = config.resolve_work_dir()
    assert resolved == custom.resolve()
    assert config.is_ascii_path(resolved)


def test_resolve_work_dir_skips_non_ascii_localappdata(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.delenv("MANIM_STUDIO_WORKDIR", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\中文用户\AppData\Local")
    ascii_temp = tmp_path / "ascii_temp"
    ascii_temp.mkdir()
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: str(ascii_temp))

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    assert "中文用户" not in str(resolved)
    if config.is_ascii_path(ascii_temp):
        assert resolved == (ascii_temp / "manim-studio-work").resolve()


def test_resolve_work_dir_falls_back_when_all_user_dirs_non_ascii(monkeypatch) -> None:
    monkeypatch.delenv("MANIM_STUDIO_WORKDIR", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\张三\AppData\Local")
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: r"C:\Users\张三\Temp")

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    if os.name == "nt":
        assert resolved == Path("C:/manim_studio_work")
    else:
        assert resolved == Path("/tmp/manim-studio-work")


def test_ensure_work_dirs_creates_subdirectories(tmp_path: Path) -> None:
    target = tmp_path / "ascii_work"
    dirs = config.ensure_work_dirs(target)

    assert dirs.root == target.resolve()
    assert dirs.cache_dir.is_dir()
    assert dirs.media_dir.is_dir()
    assert dirs.jobs_dir.is_dir()
    assert dirs.ascii_ok is True


def test_quality_presets_match_spec() -> None:
    assert config.QUALITY_PRESETS["draft"].resolution == "640,360"
    assert config.QUALITY_PRESETS["draft"].fps == 12
    assert config.QUALITY_PRESETS["draft"].is_preview is True
    assert config.QUALITY_PRESETS["draft"].timeout_seconds == 90

    assert config.QUALITY_PRESETS["preview"].resolution == "854,480"
    assert config.QUALITY_PRESETS["preview"].fps == 15
    assert config.QUALITY_PRESETS["preview"].is_preview is True
    assert config.QUALITY_PRESETS["preview"].timeout_seconds == 90

    assert config.QUALITY_PRESETS["hd720"].resolution == "1280,720"
    assert config.QUALITY_PRESETS["hd720"].fps == 30
    assert config.QUALITY_PRESETS["hd720"].is_preview is False
    assert config.QUALITY_PRESETS["hd720"].timeout_seconds == 300

    assert config.QUALITY_PRESETS["hd1080"].resolution == "1920,1080"
    assert config.QUALITY_PRESETS["hd1080"].fps == 60
    assert config.QUALITY_PRESETS["hd1080"].is_preview is False
    assert config.QUALITY_PRESETS["hd1080"].timeout_seconds == 300


def test_build_subprocess_env_sets_utf8_and_deduplicates_path() -> None:
    env = config.build_subprocess_env()
    assert env["PYTHONIOENCODING"] == "utf-8"
    assert env["PYTHONUTF8"] == "1"
    assert env["NO_COLOR"] == "1"
    assert len(env["PATH"]) > 0

    augmented = config.build_augmented_path(
        r"C:\Users\test\AppData\Local\Microsoft\WindowsApps;C:\Tools;C:\Tools"
    )
    parts = augmented.split(os.pathsep)
    norm_parts = [os.path.normcase(os.path.normpath(p)) for p in parts]
    assert len(norm_parts) == len(set(norm_parts))
