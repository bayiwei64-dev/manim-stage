"""Tests for pure-ASCII workdir resolution, quality/aspect presets, and subprocess PATH helpers."""

from __future__ import annotations

import os
from pathlib import Path

from app import config, path_discovery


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
    monkeypatch.setenv("XDG_CACHE_HOME", "/home/中文用户/.cache")
    ascii_temp = tmp_path / "ascii_temp"
    ascii_temp.mkdir()
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: str(ascii_temp))

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    assert "中文用户" not in str(resolved)
    if config.is_ascii_path(ascii_temp):
        assert resolved == (ascii_temp / "manim-stage-work").resolve()


def test_resolve_work_dir_prefers_writable_public_before_root_fallback(
    monkeypatch, tmp_path: Path
) -> None:
    monkeypatch.delenv("MANIM_STAGE_WORKDIR", raising=False)
    monkeypatch.delenv("MANIM_STUDIO_WORKDIR", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\张三\AppData\Local")
    monkeypatch.setenv("XDG_CACHE_HOME", "/home/张三/.cache")
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: r"C:\Users\张三\Temp")

    public_dir = tmp_path / "public_ascii"
    public_dir.mkdir()
    monkeypatch.setenv("PUBLIC", str(public_dir))

    # Helper works across OSes when PUBLIC is writable & ASCII
    if config.is_ascii_path(public_dir):
        assert (
            path_discovery.resolve_windows_public_ascii_dir("manim_stage_work")
            == (public_dir / "manim_stage_work").resolve()
        )

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    if os.name == "nt" and config.is_ascii_path(public_dir):
        assert resolved == (public_dir / "manim_stage_work").resolve()
    elif os.name != "nt":
        assert resolved == Path("/tmp/manim-stage-work")


def test_resolve_work_dir_falls_back_when_all_user_dirs_non_ascii_and_public_unusable(
    monkeypatch, tmp_path: Path
) -> None:
    monkeypatch.delenv("MANIM_STAGE_WORKDIR", raising=False)
    monkeypatch.delenv("MANIM_STUDIO_WORKDIR", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\张三\AppData\Local")
    monkeypatch.setenv("XDG_CACHE_HOME", "/home/张三/.cache")
    monkeypatch.setattr(config.tempfile, "gettempdir", lambda: r"C:\Users\张三\Temp")

    # Non-ASCII PUBLIC is skipped
    monkeypatch.setenv("PUBLIC", r"C:\用户\Public")
    assert path_discovery.resolve_windows_public_ascii_dir("manim_stage_work") is None

    # Unwritable PUBLIC is skipped
    readonly_public = tmp_path / "readonly_public"
    readonly_public.mkdir()
    monkeypatch.setenv("PUBLIC", str(readonly_public))
    monkeypatch.setattr(path_discovery, "_is_writable_dir", lambda _p: False)
    assert path_discovery.resolve_windows_public_ascii_dir("manim_stage_work") is None

    resolved = config.resolve_work_dir()
    assert config.is_ascii_path(resolved)
    if os.name == "nt":
        assert resolved == Path("C:/manim_stage_work")
    else:
        assert resolved == Path("/tmp/manim-stage-work")


def test_is_writable_dir_handles_existing_missing_file_and_permission_error(
    monkeypatch, tmp_path: Path
) -> None:
    writable_parent = tmp_path / "writable_parent"
    writable_parent.mkdir()
    assert path_discovery._is_writable_dir(writable_parent / "new_child") is True

    existing_child = writable_parent / "existing_child"
    existing_child.mkdir()
    assert path_discovery._is_writable_dir(existing_child) is True

    file_target = writable_parent / "not_a_dir"
    file_target.write_text("x", encoding="utf-8")
    assert path_discovery._is_writable_dir(file_target) is False

    assert path_discovery._is_writable_dir(tmp_path / "missing_parent" / "child") is False

    def _deny(*_args, **_kwargs):
        raise PermissionError("access denied")

    monkeypatch.setattr(path_discovery.tempfile, "TemporaryFile", _deny)
    assert path_discovery._is_writable_dir(existing_child) is False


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
    assert config.APP_VERSION == "2.2.0"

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


def test_allowed_origins_include_tauri_and_dynamic_port(monkeypatch) -> None:
    monkeypatch.setenv("MANIM_STAGE_PORT", "19432")
    origins = config.get_allowed_origins()
    assert "http://tauri.localhost" in origins
    assert "https://tauri.localhost" in origins
    assert "tauri://localhost" in origins
    assert "http://127.0.0.1:19432" in origins
    assert "http://localhost:19432" in origins
    assert "http://[::1]:19432" in origins


def test_resolve_tinytex_dir_override_and_non_ascii_fallback(monkeypatch, tmp_path: Path) -> None:
    custom = tmp_path / "custom_tinytex"
    monkeypatch.setenv("MANIM_STAGE_TINYTEX_DIR", str(custom))
    assert config.resolve_tinytex_dir() == custom.resolve()

    monkeypatch.delenv("MANIM_STAGE_TINYTEX_DIR", raising=False)
    if os.name == "nt":
        ascii_lad = tmp_path / "ascii_lad"
        ascii_lad.mkdir()
        monkeypatch.setenv("LOCALAPPDATA", str(ascii_lad))
        if config.is_ascii_path(ascii_lad):
            assert config.resolve_tinytex_dir() == (ascii_lad / "manim-stage" / "tinytex").resolve()

        monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\中文用户\AppData\Local")
        public_dir = tmp_path / "public_tinytex"
        public_dir.mkdir()
        monkeypatch.setenv("PUBLIC", str(public_dir))
        if config.is_ascii_path(public_dir):
            public_fallback = config.resolve_tinytex_dir()
            assert config.is_ascii_path(public_fallback)
            assert public_fallback == (public_dir / "manim_stage_tinytex").resolve()

        monkeypatch.delenv("PUBLIC", raising=False)
        fallback = config.resolve_tinytex_dir()
        assert config.is_ascii_path(fallback)
        assert fallback == Path("C:/manim_stage_tinytex")


def test_build_augmented_path_prioritizes_bundled_ffmpeg_python_and_tinytex(
    monkeypatch, tmp_path: Path
) -> None:
    ffmpeg_env_dir = tmp_path / "env_ffmpeg_bin"
    ffmpeg_env_dir.mkdir()
    res_dir = tmp_path / "resources"
    res_ffmpeg_dir = res_dir / "runtime" / "ffmpeg" / "bin"
    res_ffmpeg_dir.mkdir(parents=True)
    tinytex_root = tmp_path / "tinytex_home"
    tinytex_bin = tinytex_root / "bin" / "windows"
    tinytex_bin.mkdir(parents=True)
    system_dir = tmp_path / "sys_tools"
    system_dir.mkdir()

    monkeypatch.setenv("MANIM_STAGE_FFMPEG_DIR", str(ffmpeg_env_dir))
    monkeypatch.setenv("MANIM_STAGE_RESOURCE_DIR", str(res_dir))
    monkeypatch.setenv("MANIM_STAGE_TINYTEX_DIR", str(tinytex_root))

    augmented = config.build_augmented_path(str(system_dir))
    norm_parts = [os.path.normcase(os.path.normpath(p)) for p in augmented.split(os.pathsep)]

    idx_env_ffmpeg = norm_parts.index(
        os.path.normcase(os.path.normpath(str(ffmpeg_env_dir.resolve())))
    )
    idx_res_ffmpeg = norm_parts.index(
        os.path.normcase(os.path.normpath(str(res_ffmpeg_dir.resolve())))
    )
    idx_python = norm_parts.index(
        os.path.normcase(os.path.normpath(str(Path(config.sys.executable).resolve().parent)))
    )
    idx_tinytex = norm_parts.index(os.path.normcase(os.path.normpath(str(tinytex_bin.resolve()))))
    idx_system = norm_parts.index(os.path.normcase(os.path.normpath(str(system_dir.resolve()))))

    assert idx_env_ffmpeg < idx_res_ffmpeg < idx_python < idx_tinytex < idx_system
