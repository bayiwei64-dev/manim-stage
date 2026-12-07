"""Tests for structured Manim traceback and LaTeX .log error parsing (en default + zh)."""

from __future__ import annotations

import re
from pathlib import Path

from app.services.error_parser import parse_render_error

_CJK_RE = re.compile(r"[\u4e00-\u9fff]")


def test_parse_latex_log_file_and_scene_line_number_bilingual(tmp_path: Path) -> None:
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
        "Manim Community v0.22.1\n"
        "Traceback (most recent call last):\n"
        '  File "C:\\manim_stage_work\\jobs\\job1\\scene.py", line 27, in construct\n'
        '    eq_1 = MathTex(r"\\frac{d}{dx} \\sinn(x)")\n'
        '  File "C:\\venv\\Lib\\site-packages\\manim\\mobject\\text\\tex_mobject.py", line 142, in __init__\n'
        f"ValueError: latex error converting to dvi. See log output above or the log file: {tex_log}\n"
    )

    err_en = parse_render_error(raw_output, return_code=1, lang="en")
    assert err_en.category == "latex"
    assert err_en.lineNumber == 27
    assert "Undefined LaTeX command" in err_en.title
    assert "Undefined control sequence" in err_en.detail
    assert "l.14" in err_en.detail
    assert not _CJK_RE.search(err_en.model_dump_json())

    err_zh = parse_render_error(raw_output, return_code=1, lang="zh")
    assert err_zh.category == "latex"
    assert err_zh.lineNumber == 27
    assert "未定义命令" in err_zh.title
    assert "TeX Log 摘录" in err_zh.rawLog


def test_parse_latex_missing_brace_from_log_file(tmp_path: Path) -> None:
    tex_log = tmp_path / "brace.log"
    tex_log.write_text("! Missing } inserted.\nl.9 \\frac{1}{2\n", encoding="utf-8")
    raw = (
        'File "C:\\work\\jobs\\j2\\scene.py", line 12, in construct\n'
        f"ValueError: latex error converting to dvi. See log file: {tex_log}\n"
    )
    err = parse_render_error(raw, return_code=1, lang="zh")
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
    err_en = parse_render_error(raw, return_code=1, lang="en")
    assert err_en.category == "runtime"
    assert err_en.lineNumber == 19
    assert "Undefined" in err_en.title
    assert "unknown_var" in err_en.detail

    err_zh = parse_render_error(raw, return_code=1, lang="zh")
    assert "未定义" in err_zh.title


def test_parse_rich_box_traceback_skips_internal_manim_scene() -> None:
    raw = (
        "┌──── Traceback (most recent call last) ────┐\n"
        "│ C:\\venv\\Lib\\site-packages\\manim\\scene\\scene.py:320 in render │\n"
        "│ C:\\work\\jobs\\j99\\scene.py:14 in construct │\n"
        "└───────────────────────────────────────────┘\n"
        "ZeroDivisionError: float division by zero\n"
    )
    err = parse_render_error(raw, return_code=1, lang="en")
    assert err.category == "runtime"
    assert err.lineNumber == 14
    assert "Division by zero" in err.title


def test_parse_missing_ffmpeg_env_error() -> None:
    raw = (
        "Traceback (most recent call last):\n"
        '  File "C:\\work\\jobs\\j5\\scene.py", line 8, in construct\n'
        "FileNotFoundError: [WinError 2] The system cannot find the file specified: 'ffmpeg'\n"
    )
    err = parse_render_error(raw, return_code=1, lang="en")
    assert err.category == "env"
    assert "FFmpeg" in err.title


def test_parse_timeout_in_tex_stage() -> None:
    raw = "INFO Writing \\frac{1}{2} to C:\\work\\media\\Tex\\abc.tex\nRunning pdflatex..."
    err = parse_render_error(raw, timed_out=True, lang="en")
    assert err.category == "timeout"
    assert "LaTeX" in err.title
    assert "initexmf" in err.suggestion


def test_parse_cancelled() -> None:
    err = parse_render_error("partial log", cancelled=True, lang="en")
    assert err.category == "cancelled"
    assert err.lineNumber is None
    assert not _CJK_RE.search(err.model_dump_json())
