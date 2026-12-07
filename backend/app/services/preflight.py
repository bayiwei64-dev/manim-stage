"""Preflight AST validation and environment capability gating before launching Manim."""

from __future__ import annotations

import ast
import keyword

from app.models.env import EnvCheckResponse
from app.models.error import RenderError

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
        # Detect Axes(axis_config={"include_numbers": True}) without custom label_constructor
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
) -> RenderError | None:
    """Validate scene Python syntax, target Scene class existence, and local tool capabilities."""
    # 1. Validate sceneClassName identifier
    if not scene_class_name.isidentifier() or keyword.iskeyword(scene_class_name):
        return RenderError(
            category="syntax",
            lineNumber=None,
            title="场景类名不合法",
            detail=f"场景类名 `{scene_class_name}` 不是有效的 Python 标识符（不能包含空格、特殊符号或 Python 关键字）。",
            suggestion="请在右侧「场景设置」中将场景类名修改为英文字母开头的驼峰命名，例如 `MyMathScene`。",
            rawLog="",
        )

    # 2. Parse Python AST
    try:
        tree = ast.parse(code, filename="scene.py")
    except SyntaxError as exc:
        lineno = exc.lineno
        err_text = (exc.text or "").rstrip("\r\n")
        msg = exc.msg or "语法解析失败"

        suggestion = "请检查报错代码行的括号、引号、冒号或缩进是否完整。"
        if "unterminated" in msg.lower() or err_text.rstrip().endswith("\\"):
            suggestion = (
                "字符串未正确闭合；如果使用原始字符串 r\"...\" 书写 LaTeX，末尾不能以单个反斜杠 `\\` 结尾。"
            )

        detail_parts = [f"第 {lineno} 行语法错误：{msg}" if lineno else f"语法错误：{msg}"]
        if err_text:
            detail_parts.append(f"代码片段：{err_text.strip()}")

        return RenderError(
            category="syntax",
            lineNumber=lineno,
            title="Python 代码存在语法错误",
            detail="；".join(detail_parts),
            suggestion=suggestion,
            rawLog=f"SyntaxError: {msg} (line {lineno})\n{err_text}".strip(),
        )

    # 3. Verify target Scene class exists in AST
    defined_classes: list[str] = [
        node.name for node in ast.walk(tree) if isinstance(node, ast.ClassDef)
    ]
    if scene_class_name not in defined_classes:
        found_str = "、".join(defined_classes) if defined_classes else "（未定义任何类）"
        return RenderError(
            category="syntax",
            lineNumber=None,
            title=f"未找到场景类 `{scene_class_name}`",
            detail=f"源码中已定义的类：{found_str}，但找不到目标渲染类 `{scene_class_name}`。",
            suggestion=f"请确认代码中包含 `class {scene_class_name}(Scene):`，或在场景设置中修正类名。",
            rawLog="",
        )

    # 4. Basic environment capability check
    if not env_status.readyForBasic:
        missing: list[str] = []
        if env_status.tools.python.status != "ok":
            missing.append("Python")
        if env_status.tools.manim.status != "ok":
            missing.append("Manim CE")
        if env_status.tools.ffmpeg.status not in ("ok", "warning") or not env_status.tools.ffmpeg.path:
            missing.append("FFmpeg")
        missing_str = "、".join(missing) or "基础依赖"
        return RenderError(
            category="env",
            lineNumber=None,
            title="本地基础渲染环境尚未就绪",
            detail=f"缺少或未就绪的基础组件：{missing_str}。",
            suggestion="请点击顶部「环境体检」查看详情并复制一键安装命令，安装完成后点击「重新检测」。",
            rawLog="",
        )

    # 5. LaTeX environment capability check (explicit flag OR detected in AST)
    needs_latex = requires_latex or detect_latex_usage_in_ast(tree)
    if needs_latex and not env_status.readyForLatex:
        if not env_status.workDirAsciiOk:
            return RenderError(
                category="env",
                lineNumber=None,
                title="渲染工作目录包含非 ASCII 字符，无法编译 LaTeX",
                detail=f"当前工作目录 `{env_status.workDir}` 包含中文或非 ASCII 字符，pdflatex/dvisvgm 在该路径下会失败。",
                suggestion="请将环境变量 `MANIM_STUDIO_WORKDIR` 设为纯英文路径（例如 `C:\\manim_studio_work`）后重启后端。",
                rawLog="",
            )

        missing_tex: list[str] = []
        if env_status.tools.latex.status != "ok":
            missing_tex.append("LaTeX (pdflatex)")
        if env_status.tools.dvisvgm.status != "ok":
            missing_tex.append("dvisvgm")
        missing_tex_str = "、".join(missing_tex) or "LaTeX 工具链"

        return RenderError(
            category="env",
            lineNumber=None,
            title="当前场景需要 LaTeX，但本机尚未安装",
            detail=f"检测到场景包含 MathTex/Tex 公式或 LaTeX 数字标签，但本机缺少：{missing_tex_str}。",
            suggestion=(
                "可点击顶部「环境体检」安装 MiKTeX（Windows: winget install --id MiKTeX.MiKTeX -e）；"
                "或先改用「文字(Text)+函数曲线+几何图形」免 LaTeX 模板。"
            ),
            rawLog="",
        )

    return None
