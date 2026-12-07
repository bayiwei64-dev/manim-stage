"""Tests for pure-ASCII workdir resolution, quality/aspect presets, and subprocess PATH helpers."""

from __future__ import annotations

import os
from pathlib import Path

from app import config


def test_resolve_work_dir_respects_manim_stage_and_legacy_env(monkeypatch, tmp_path: Path) -> None:
    legacy = tmp_path / "legacy_work"
    stage = tmp_path / "stage_work"
    monkeypatch.delenv("MANIM_STAGE_WORKDIR", raising=False)
    monkeypatch.setenv("MANIM_STUDIO_WORKDIR", str(legacy))
    assert config.resolve_work_dir() == legacy.resolve()

    # MANIM_STAGE_WORKDIR takes precedence over MANIM_STUDIO_WORKDIR
    monkeypatch.setenv("MANIM_STAGE_WORKDIR", str(stage))
    resolved = config.resolve_work_dir()
    assert resolved == stage.resolve()
    assert config.is_ascii_path(resolved)


def test_resolve_work_dir_skips_non_ascii_localappdata(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.delenv("MANIM_STAGE_WORKDIR", raising=False)
    monkeypatch.delenv("MANIM_STUDIO_WORKDIR", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\中文用户\AppData\Local")
    ascii_temp = tmp_path / "ascii_temp"
    ascii_temp.mkdir()
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: str(ascii_temp))

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    assert "中文用户" not in str(resolved)
    if config.is_ascii_path(ascii_temp):
        assert resolved == (ascii_temp / "manim-stage-work").resolve()


def test_resolve_work_dir_falls_back_when_all_user_dirs_non_ascii(monkeypatch) -> None:
    monkeypatch.delenv("MANIM_STAGE_WORKDIR", raising=False)
    monkeypatch.delenv("MANIM_STUDIO_WORKDIR", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\张三\AppData\Local")
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: r"C:\Users\张三\Temp")

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    if os.name == "nt":
        assert resolved == Path("C:/manim_stage_work")
    else:
        assert resolved == Path("/tmp/manim-stage-work")


def test_ensure_work_dirs_creates_subdirectories(tmp_path: Path) -> None:
    target = tmp_path / "ascii_work"
    dirs = config.ensure_work_dirs(target)

    assert dirs.root == target.resolve()
    assert dirs.cache_dir.is_dir()
    assert dirs.media_dir.is_dir()
    assert dirs.jobs_dir.is_dir()
    assert dirs.ascii_ok is True


def test_quality_presets_match_spec() -> None:
    assert config.APP_NAME == "ManimStage"
    assert config.APP_VERSION == "2.1.0"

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


def test_resolve_render_profile_aspect_ratios_png_webm_and_gif_fps_caps() -> None:
    p_9_16 = config.resolve_render_profile("draft", "9:16", "mp4")
    assert p_9_16.resolution == "360,640"
    assert p_9_16.fps == 12
    assert p_9_16.frame_width == 4.5
    assert p_9_16.frame_height == 8.0
    assert p_9_16.is_preview is True

    p_1_1 = config.resolve_render_profile("preview", "1:1", "mp4")
    assert p_1_1.resolution == "600,600"
    assert p_1_1.fps == 15
    assert p_1_1.frame_width == 8.0
    assert p_1_1.frame_height == 8.0

    p_hd_9_16 = config.resolve_render_profile("hd1080", "9:16", "mp4")
    assert p_hd_9_16.resolution == "1080,1920"
    assert p_hd_9_16.fps == 60
    assert p_hd_9_16.is_preview is False

    # Still PNG uses preemptible preview lane even at HD resolution
    p_png = config.resolve_render_profile("hd720", "16:9", "png", transparent=True)
    assert p_png.is_preview is True
    assert p_png.transparent is True

    # WebM and GIF run on export lane (not cancelled by preview edits)
    p_webm = config.resolve_render_profile("preview", "16:9", "webm", transparent=True)
    assert p_webm.is_preview is False
    assert p_webm.transparent is True

    p_gif_draft = config.resolve_render_profile("draft", "16:9", "gif")
    assert p_gif_draft.fps == 10
    assert p_gif_draft.output_format == "gif"
    assert p_gif_draft.is_preview is False

    p_gif_hd = config.resolve_render_profile("hd1080", "1:1", "gif")
    assert p_gif_hd.resolution == "1080,1080"
    assert p_gif_hd.fps == 15
    assert p_gif_hd.is_preview is False


def test_build_subprocess_env_sets_utf8_and_deduplicates_path() -> None:
    env = config.build_subprocess_env()
    assert env["PYTHONIOENCODING"] == "utf-8"
    assert env["PYTHONUTF8"] == "1"
    assert env["NO_COLOR"] == "1"
    assert env["COLUMNS"] == "1000"
    assert len(env["PATH"]) > 0

    augmented = config.build_augmented_path(
        r"C:\Users\test\AppData\Local\Microsoft\WindowsApps;C:\Tools;C:\Tools"
    )
    parts = augmented.split(os.pathsep)
    norm_parts = [os.path.normcase(os.path.normpath(p)) for p in parts]
    assert len(norm_parts) == len(set(norm_parts))
