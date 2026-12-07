"""Preflight AST validation, format/alpha compatibility, and capability gating."""

from __future__ import annotations

import ast
import keyword

from app.i18n import DEFAULT_LANG, Lang, tr
from app.models.env import EnvCheckResponse
from app.models.error import RenderError
from app.models.render import OutputFormat

_LATEX_SYMBOL_NAMES: frozenset[str] = frozenset(
    {
        "MathTex",
        "Tex",
        "SingleStringMathTex",
        "TexTemplate",
        "Title",
        "BulletedList",
        "Matrix",
        "IntegerMatrix",
        "DecimalMatrix",
        "MathTable",
        "DecimalNumber",
    }
)

_LATEX_METHOD_NAMES: frozenset[str] = frozenset({"get_tex"})


def detect_latex_usage_in_ast(tree: ast.AST) -> bool:
    """Inspect parsed Python AST to detect Manim constructs that require LaTeX."""
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id in _LATEX_SYMBOL_NAMES:
            return True
        if isinstance(node, ast.Attribute) and (
            node.attr in _LATEX_SYMBOL_NAMES or node.attr in _LATEX_METHOD_NAMES
        ):
            return True
        if isinstance(node, ast.Dict):
            keys_map: dict[str, ast.AST] = {}
            for k, v in zip(node.keys, node.values):
                if isinstance(k, ast.Constant) and isinstance(k.value, str):
                    keys_map[k.value] = v
            inc = keys_map.get("include_numbers")
            if (
                isinstance(inc, ast.Constant)
                and inc.value is True
                and "label_constructor" not in keys_map
            ):
                return True
        if isinstance(node, ast.Call):
            has_label_ctor = any(kw.arg == "label_constructor" for kw in node.keywords)
            for kw in node.keywords:
                if (
                    kw.arg == "include_numbers"
                    and isinstance(kw.value, ast.Constant)
                    and kw.value.value is True
                    and not has_label_ctor
                ):
                    return True
    return False


def preflight_check(
    code: str,
    scene_class_name: str,
    requires_latex: bool,
    env_status: EnvCheckResponse,
    output_format: OutputFormat = "mp4",
    transparent: bool = False,
    lang: Lang = DEFAULT_LANG,
) -> RenderError | None:
    """Validate format options, Python syntax, Scene class existence, and local tool capabilities."""
    # 0. Transparent alpha is unsupported in H.264 MP4
    if transparent and output_format == "mp4":
        return RenderError(
            category="syntax",
            lineNumber=None,
            title=tr(
                lang,
                "MP4 does not support transparent backgrounds",
                "MP4 格式不支持透明背景导出",
            ),
            detail=tr(
                lang,
                "H.264 MP4 cannot store an alpha channel (`transparent=true` with `outputFormat='mp4'`).",
                "MP4 视频不支持 Alpha 透明通道（当前同时启用了透明背景与 MP4 格式）。",
            ),
            suggestion=tr(
                lang,
                "Choose WebM (VP9 alpha), GIF, or Still PNG for transparent exports.",
                "请改用 WebM（支持透明视频）、GIF 动图或静态 PNG 导出透明背景。",
            ),
            rawLog="",
        )

    # 1. Validate sceneClassName identifier
    if not scene_class_name.isidentifier() or keyword.iskeyword(scene_class_name):
        return RenderError(
            category="syntax",
            lineNumber=None,
            title=tr(lang, "Invalid scene class name", "场景类名不合法"),
            detail=tr(
                lang,
                f"Scene class name `{scene_class_name}` is not a valid Python identifier.",
                f"场景类名 `{scene_class_name}` 不是有效的 Python 标识符（不能包含空格、特殊符号或 Python 关键字）。",
            ),
            suggestion=tr(
                lang,
                "Update the Scene Class Name in Scene Settings to a valid CamelCase identifier such as `MyMathScene`.",
                "请在右侧「场景设置」中将场景类名修改为英文字母开头的驼峰命名，例如 `MyMathScene`。",
            ),
            rawLog="",
        )

    # 2. Parse Python AST
    try:
        tree = ast.parse(code, filename="scene.py")
    except SyntaxError as exc:
        lineno = exc.lineno
        err_text = (exc.text or "").rstrip("\r\n")
        msg = exc.msg or tr(lang, "syntax error", "语法解析失败")

        if "unterminated" in msg.lower() or err_text.rstrip().endswith("\\"):
            suggestion = tr(
                lang,
                'Unterminated string literal; raw LaTeX strings like r"..." cannot end with a single trailing backslash `\\`.',
                '字符串未正确闭合；如果使用原始字符串 r"..." 书写 LaTeX，末尾不能以单个反斜杠 `\\` 结尾。',
            )
        else:
            suggestion = tr(
                lang,
                "Check parentheses, quotes, colons, and indentation around the highlighted line.",
                "请检查报错代码行的括号、引号、冒号或缩进是否完整。",
            )

        if lang == "zh":
            detail_parts = [f"第 {lineno} 行语法错误：{msg}" if lineno else f"语法错误：{msg}"]
            if err_text:
                detail_parts.append(f"代码片段：{err_text.strip()}")
            detail_str = "；".join(detail_parts)
        else:
            detail_parts = [f"Line {lineno}: {msg}" if lineno else msg]
            if err_text:
                detail_parts.append(f"Snippet: {err_text.strip()}")
            detail_str = "; ".join(detail_parts)

        return RenderError(
            category="syntax",
            lineNumber=lineno,
            title=tr(lang, "Python syntax error", "Python 代码存在语法错误"),
            detail=detail_str,
            suggestion=suggestion,
            rawLog=f"SyntaxError: {msg} (line {lineno})\n{err_text}".strip(),
        )

    # 3. Verify target Scene class exists in AST
    defined_classes: list[str] = [
        node.name for node in ast.walk(tree) if isinstance(node, ast.ClassDef)
    ]
    if scene_class_name not in defined_classes:
        found_str = (
            ", ".join(defined_classes)
            if defined_classes
            else tr(lang, "(no classes defined)", "（未定义任何类）")
        )
        return RenderError(
            category="syntax",
            lineNumber=None,
            title=tr(
                lang,
                f"Scene class `{scene_class_name}` not found",
                f"未找到场景类 `{scene_class_name}`",
            ),
            detail=tr(
                lang,
                f"Classes defined in code: {found_str}; target scene class `{scene_class_name}` was not found.",
                f"源码中已定义的类：{found_str}，但找不到目标渲染类 `{scene_class_name}`。",
            ),
            suggestion=tr(
                lang,
                f"Ensure the script defines `class {scene_class_name}(Scene):` or update Scene Class Name in Scene Settings.",
                f"请确认代码中包含 `class {scene_class_name}(Scene):`，或在场景设置中修正类名。",
            ),
            rawLog="",
        )

    # 4. Basic environment capability check
    if not env_status.readyForBasic:
        missing: list[str] = []
        if env_status.tools.python.status != "ok":
            missing.append("Python")
        if env_status.tools.manim.status != "ok":
            missing.append("Manim CE")
        if (
            env_status.tools.ffmpeg.status not in ("ok", "warning")
            or not env_status.tools.ffmpeg.path
        ):
            missing.append("FFmpeg")
        missing_str = (
            ", ".join(missing) if missing else tr(lang, "core dependencies", "基础依赖")
        )
        return RenderError(
            category="env",
            lineNumber=None,
            title=tr(lang, "Local render environment is not ready", "本地基础渲染环境尚未就绪"),
            detail=tr(
                lang,
                f"Missing or unhealthy core tools: {missing_str}.",
                f"缺少或未就绪的基础组件：{missing_str}。",
            ),
            suggestion=tr(
                lang,
                "Open Env Doctor in the top bar for install commands, then click Recheck.",
                "请点击顶部「环境体检」查看详情并复制一键安装命令，安装完成后点击「重新检测」。",
            ),
            rawLog="",
        )

    # 5. LaTeX environment capability check (explicit flag OR detected in AST)
    needs_latex = requires_latex or detect_latex_usage_in_ast(tree)
    if needs_latex and not env_status.readyForLatex:
        if not env_status.workDirAsciiOk:
            return RenderError(
                category="env",
                lineNumber=None,
                title=tr(
                    lang,
                    "Render workdir contains non-ASCII characters (LaTeX blocked)",
                    "渲染工作目录包含非 ASCII 字符，无法编译 LaTeX",
                ),
                detail=tr(
                    lang,
                    f"Current workdir `{env_status.workDir}` contains non-ASCII characters, which break pdflatex/dvisvgm.",
                    f"当前工作目录 `{env_status.workDir}` 包含中文或非 ASCII 字符，pdflatex/dvisvgm 在该路径下会失败。",
                ),
                suggestion=tr(
                    lang,
                    "Set `MANIM_STAGE_WORKDIR` to a pure ASCII path (e.g. `C:\\manim_stage_work`) and restart the backend.",
                    "请将环境变量 `MANIM_STAGE_WORKDIR` 设为纯英文路径（例如 `C:\\manim_stage_work`）后重启后端。",
                ),
                rawLog="",
            )

        missing_tex: list[str] = []
        if env_status.tools.latex.status != "ok":
            missing_tex.append("LaTeX (pdflatex)")
        if env_status.tools.dvisvgm.status != "ok":
            missing_tex.append("dvisvgm")
        missing_tex_str = (
            ", ".join(missing_tex) if missing_tex else tr(lang, "LaTeX toolchain", "LaTeX 工具链")
        )

        return RenderError(
            category="env",
            lineNumber=None,
            title=tr(
                lang,
                "Scene requires LaTeX, which is not installed locally",
                "当前场景需要 LaTeX，但本机尚未安装",
            ),
            detail=tr(
                lang,
                f"Detected MathTex/Tex formulas or LaTeX axis numbers, but local tools are missing: {missing_tex_str}.",
                f"检测到场景包含 MathTex/Tex 公式或 LaTeX 数字标签，但本机缺少：{missing_tex_str}。",
            ),
            suggestion=tr(
                lang,
                "Open Env Doctor to install TeX Live / MiKTeX, or switch to a no-LaTeX template (Text, curves, geometry).",
                "可点击顶部「环境体检」安装 TeX Live / MiKTeX；或先改用「文字(Text)+函数曲线+几何图形」免 LaTeX 模板。",
            ),
            rawLog="",
        )

    return None
