"""Tests for preflight AST validation, transparent MP4 rejection, and capability gating."""

from __future__ import annotations

from app.models.env import EnvCheckResponse, EnvToolsMap, ToolCheckResult
from app.services.preflight import preflight_check


def _make_env(
    ready_basic: bool = True,
    ready_latex: bool = True,
    ascii_ok: bool = True,
) -> EnvCheckResponse:
    return EnvCheckResponse(
        readyForBasic=ready_basic,
        readyForLatex=ready_latex,
        workDir=r"C:\manim_stage_work" if ascii_ok else r"C:\中文\work",
        workDirAsciiOk=ascii_ok,
        platform="Windows",
        tools=EnvToolsMap(
            python=ToolCheckResult(name="Python", status="ok", version="3.12.16", detail="ok"),
            manim=ToolCheckResult(
                name="Manim CE",
                status="ok" if ready_basic else "missing",
                version="0.22.1" if ready_basic else None,
                detail="ok" if ready_basic else "missing",
            ),
            ffmpeg=ToolCheckResult(
                name="FFmpeg",
                status="ok" if ready_basic else "missing",
                version="7.1" if ready_basic else None,
                path=r"C:\ffmpeg.exe" if ready_basic else None,
                detail="ok" if ready_basic else "missing",
            ),
            latex=ToolCheckResult(
                name="LaTeX (pdflatex)",
                status="ok" if ready_latex else "missing",
                detail="ok" if ready_latex else "missing",
            ),
            dvisvgm=ToolCheckResult(
                name="dvisvgm",
                status="ok" if ready_latex else "missing",
                detail="ok" if ready_latex else "missing",
            ),
            miktexAutoInstall=ToolCheckResult(
                name="MiKTeX Auto-Install",
                status="ok" if ready_latex else "na",
                detail="ok",
            ),
        ),
    )


def test_preflight_valid_basic_scene() -> None:
    code = (
        "from manim import *\n\n"
        "class DemoScene(Scene):\n"
        "    def construct(self):\n"
        "        c = Circle()\n"
        "        self.play(Create(c))\n"
    )
    err = preflight_check(
        code, "DemoScene", requires_latex=False, env_status=_make_env(True, False)
    )
    assert err is None


def test_preflight_rejects_transparent_mp4_in_both_languages() -> None:
    code = "class Demo(Scene):\n    pass\n"
    err_en = preflight_check(
        code, "Demo", False, _make_env(), output_format="mp4", transparent=True, lang="en"
    )
    assert err_en is not None
    assert err_en.category == "syntax"
    assert "MP4" in err_en.title

    err_zh = preflight_check(
        code, "Demo", False, _make_env(), output_format="mp4", transparent=True, lang="zh"
    )
    assert err_zh is not None
    assert "透明" in err_zh.title

    # WebM, GIF, and PNG allow transparent=True
    for fmt in ("webm", "gif", "png"):
        assert (
            preflight_check(
                code, "Demo", False, _make_env(), output_format=fmt, transparent=True, lang="en"
            )
            is None
        )


def test_preflight_rejects_invalid_scene_class_name() -> None:
    code = "class Demo(Scene):\n    pass\n"
    err_en = preflight_check(
        code, "123Invalid", requires_latex=False, env_status=_make_env(), lang="en"
    )
    assert err_en is not None
    assert err_en.category == "syntax"
    assert "Invalid scene class name" in err_en.title

    err_zh = preflight_check(
        code, "123Invalid", requires_latex=False, env_status=_make_env(), lang="zh"
    )
    assert err_zh is not None
    assert "场景类名" in err_zh.title


def test_preflight_extracts_syntax_error_line_number() -> None:
    code = (
        "from manim import *\n"
        "class Demo(Scene):\n"
        "    def construct(self):\n"
        "        x = (1 + 2\n"
        "        self.wait(1)\n"
    )
    err = preflight_check(code, "Demo", requires_latex=False, env_status=_make_env())
    assert err is not None
    assert err.category == "syntax"
    assert err.lineNumber in (4, 5)


def test_preflight_rejects_missing_scene_class() -> None:
    code = "from manim import *\nclass OtherScene(Scene):\n    pass\n"
    err = preflight_check(code, "TargetScene", requires_latex=False, env_status=_make_env())
    assert err is not None
    assert err.category == "syntax"
    assert "TargetScene" in err.title
    assert "OtherScene" in err.detail


def test_preflight_blocks_when_basic_env_missing() -> None:
    code = "class Demo(Scene):\n    pass\n"
    err = preflight_check(code, "Demo", requires_latex=False, env_status=_make_env(False, False))
    assert err is not None
    assert err.category == "env"


def test_preflight_detects_mathtex_via_ast_when_latex_missing() -> None:
    code = (
        "from manim import *\n"
        "class EqScene(Scene):\n"
        "    def construct(self):\n"
        "        eq = MathTex(r'a^2 + b^2 = c^2')\n"
        "        self.play(Write(eq))\n"
    )
    err = preflight_check(code, "EqScene", requires_latex=False, env_status=_make_env(True, False))
    assert err is not None
    assert err.category == "env"
    assert "LaTeX" in err.title


def test_preflight_detects_axes_include_numbers_true_when_latex_missing() -> None:
    code = (
        "from manim import *\n"
        "class AxesScene(Scene):\n"
        "    def construct(self):\n"
        "        axes = Axes(axis_config={'include_numbers': True})\n"
        "        self.play(Create(axes))\n"
    )
    err = preflight_check(
        code, "AxesScene", requires_latex=False, env_status=_make_env(True, False)
    )
    assert err is not None
    assert err.category == "env"


def test_preflight_allows_axes_without_numbers_in_basic_mode() -> None:
    code = (
        "from manim import *\n"
        "class AxesScene(Scene):\n"
        "    def construct(self):\n"
        "        axes = Axes(axis_config={'include_numbers': False})\n"
        "        self.play(Create(axes))\n"
    )
    err = preflight_check(
        code, "AxesScene", requires_latex=False, env_status=_make_env(True, False)
    )
    assert err is None


def test_preflight_brace_get_tex_vs_get_text_and_number_line() -> None:
    brace_tex_code = (
        "from manim import *\n"
        "class BraceTexScene(Scene):\n"
        "    def construct(self):\n"
        "        c = Circle()\n"
        "        b = Brace(c, DOWN)\n"
        "        lbl = b.get_tex(r'2r')\n"
        "        self.play(Create(VGroup(b, lbl)))\n"
    )
    err = preflight_check(
        brace_tex_code, "BraceTexScene", requires_latex=False, env_status=_make_env(True, False)
    )
    assert err is not None
    assert err.category == "env"

    brace_text_code = (
        "from manim import *\n"
        "class BraceTextScene(Scene):\n"
        "    def construct(self):\n"
        "        c = Circle()\n"
        "        b = Brace(c, DOWN)\n"
        "        lbl = b.get_text('Diameter')\n"
        "        self.play(Create(VGroup(b, lbl)))\n"
    )
    assert (
        preflight_check(
            brace_text_code,
            "BraceTextScene",
            requires_latex=False,
            env_status=_make_env(True, False),
        )
        is None
    )

    nl_latex = (
        "from manim import *\n"
        "class NLScene(Scene):\n"
        "    def construct(self):\n"
        "        nl = NumberLine(x_range=[-3, 3, 1], include_numbers=True)\n"
        "        self.play(Create(nl))\n"
    )
    nl_err = preflight_check(
        nl_latex, "NLScene", requires_latex=False, env_status=_make_env(True, False)
    )
    assert nl_err is not None
    assert nl_err.category == "env"

    nl_basic = nl_latex.replace("include_numbers=True", "include_numbers=False")
    assert (
        preflight_check(
            nl_basic, "NLScene", requires_latex=False, env_status=_make_env(True, False)
        )
        is None
    )
