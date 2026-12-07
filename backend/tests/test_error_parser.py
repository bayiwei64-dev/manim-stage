"""Tests for structured Manim traceback and LaTeX .log error parsing."""

from __future__ import annotations

from pathlib import Path

from app.services.error_parser import parse_render_error


def test_parse_latex_log_file_and_scene_line_number(tmp_path: Path) -> None:
    tex_log = tmp_path / "abc123.log"
    tex_log.write_text(
        "This is pdfTeX, Version 3.141592653\n"
        "! Undefined control sequence.\n"
        "l.14 \\frac{d}{dx} \\sinn\n"
        "                       (x)\n"
        "The control sequence at the end of the top line\n",
        encoding="utf-8",
    )

    raw_output = (
        "Manim Community v0.19.0\n"
        "Traceback (most recent call last):\n"
        '  File "C:\\manim_studio_work\\jobs\\job1\\scene.py", line 27, in construct\n'
        '    eq_1 = MathTex(r"\\frac{d}{dx} \\sinn(x)")\n'
        '  File "C:\\venv\\Lib\\site-packages\\manim\\mobject\\text\\tex_mobject.py", line 142, in __init__\n'
        f"ValueError: latex error converting to dvi. See log file: {tex_log}\n"
    )

    err = parse_render_error(raw_output, return_code=1)
    assert err.category == "latex"
    assert err.lineNumber == 27
    assert "未定义命令" in err.title
    assert "Undefined control sequence" in err.detail
    assert "l.14" in err.detail
    assert "TeX Log 摘录" in err.rawLog


def test_parse_latex_missing_brace_from_log_file(tmp_path: Path) -> None:
    tex_log = tmp_path / "brace.log"
    tex_log.write_text(
        "! Missing } inserted.\n"
        "l.9 \\frac{1}{2\n",
        encoding="utf-8",
    )
    raw = (
        'File "C:\\work\\jobs\\j2\\scene.py", line 12, in construct\n'
        f"ValueError: latex error converting to dvi. See log file: {tex_log}\n"
    )
    err = parse_render_error(raw, return_code=1)
    assert err.category == "latex"
    assert err.lineNumber == 12
    assert "括号" in err.title


def test_parse_python_name_error_with_ansi_codes() -> None:
    raw = (
        "\x1b[31mTraceback (most recent call last):\x1b[0m\n"
        '  File "C:\\work\\jobs\\j3\\scene.py", line 19, in construct\n'
        "    self.play(Write(unknown_var))\n"
        "NameError: name 'unknown_var' is not defined\n"
    )
    err = parse_render_error(raw, return_code=1)
    assert err.category == "runtime"
    assert err.lineNumber == 19
    assert "未定义" in err.title
    assert "unknown_var" in err.detail


def test_parse_zero_division_error() -> None:
    raw = (
        "Traceback (most recent call last):\n"
        '  File "C:\\work\\jobs\\j4\\scene.py", line 33, in <lambda>\n'
        "    curve = axes.plot(lambda x: 1 / x)\n"
        "ZeroDivisionError: float division by zero\n"
    )
    err = parse_render_error(raw, return_code=1)
    assert err.category == "runtime"
    assert err.lineNumber == 33
    assert "除以零" in err.title


def test_parse_missing_ffmpeg_env_error() -> None:
    raw = (
        "Traceback (most recent call last):\n"
        '  File "C:\\work\\jobs\\j5\\scene.py", line 8, in construct\n'
        "FileNotFoundError: [WinError 2] The system cannot find the file specified: 'ffmpeg'\n"
    )
    err = parse_render_error(raw, return_code=1)
    assert err.category == "env"
    assert "FFmpeg" in err.title


def test_parse_timeout_in_tex_stage() -> None:
    raw = "INFO Writing \\frac{1}{2} to C:\\work\\media\\Tex\\abc.tex\nRunning pdflatex..."
    err = parse_render_error(raw, timed_out=True)
    assert err.category == "timeout"
    assert "MiKTeX" in err.title or "LaTeX" in err.title
    assert "initexmf" in err.suggestion


def test_parse_cancelled() -> None:
    err = parse_render_error("partial log", cancelled=True)
    assert err.category == "cancelled"
    assert err.lineNumber is None


def test_parse_manim_rich_boxed_traceback_ignores_internal_manim_scene_py() -> None:
    raw = (
        "Manim Community v0.22.1\n"
        "┌───────────────────── Traceback (most recent call last) ─────────────────────┐\n"
        "│ C:\\venv\\Lib\\site-packages\\manim\\                                            │\n"
        "│ scene\\scene.py:320 in render                                                │\n"
        "│                                                                             │\n"
        "│ C:\\Users\\ASUS\\AppData\\Local\\Temp\\tmp123\\jobs\\abc123\\scene.py               │\n"
        "│ :14 in construct                                                            │\n"
        "│                                                                             │\n"
        "│ > 14 │   │   self.play(Create(undefined_circle))                            │\n"
        "└─────────────────────────────────────────────────────────────────────────────┘\n"
        "NameError: name 'undefined_circle' is not defined\n"
    )
    err = parse_render_error(raw, return_code=1)
    assert err.category == "runtime"
    assert err.lineNumber == 14
    assert "undefined_circle" in err.detail

