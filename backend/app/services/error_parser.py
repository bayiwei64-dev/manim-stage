"""Structured parser turning raw Manim/Python/LaTeX output into user-friendly Chinese errors."""

from __future__ import annotations

import re
from pathlib import Path

from app.models.error import RenderError

_ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")
_LOG_FILE_RE = re.compile(
    r"See\s+(?:log\s+output\s+above\s+or\s+)?(?:the\s+)?log\s+file:\s*[\r\n]*\s*[\"']?([^\r\n\"']+?\.log)[\"']?",
    re.IGNORECASE,
)
_TEX_LINE_CTX_RE = re.compile(r"^l\.(\d+)\s*(.*)$")
_MISSING_STY_RE = re.compile(r"File\s+[`']([^`']+\.sty)['`]\s+not\s+found", re.IGNORECASE)
_TRACEBACK_EXC_RE = re.compile(
    r"^([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception)):\s*(.*)$"
)

_MAX_RAW_LOG_CHARS = 16_000


def strip_ansi(text: str) -> str:
    """Remove ANSI escape sequences from console logs."""
    return _ANSI_RE.sub("", text)


def _trim_raw_log(text: str, extra_section: str = "") -> str:
    combined = text.strip()
    if extra_section:
        combined = f"{combined}\n\n--- TeX Log 摘录 ---\n{extra_section}".strip()
    if len(combined) <= _MAX_RAW_LOG_CHARS:
        return combined
    return "...(日志过长已截断前半部分)...\n" + combined[-_MAX_RAW_LOG_CHARS:]


def _is_internal_manim_path(path_text: str) -> bool:
    norm = path_text.replace("\\", "/").lower()
    return "site-packages/" in norm or "/manim/scene/scene.py" in norm


def _unwrap_rich_box_lines(clean_log: str) -> str:
    """Rejoin lines wrapped inside Rich traceback boxes (`│ ... │`) so paths stay intact."""
    lines = clean_log.splitlines()
    unwrapped: list[str] = []
    for raw in lines:
        stripped = raw.strip()
        if stripped.startswith("│") and stripped.endswith("│") and len(stripped) >= 2:
            inner = stripped[1:-1].strip()
            # Join continuation fragments like `:5 in construct` or wrapped path segments
            if unwrapped and inner and (
                inner.startswith(":")
                or (
                    unwrapped[-1].endswith(("\\", "/"))
                    and not inner.startswith(">")
                    and not re.match(r"^\d+\s", inner)
                )
            ):
                unwrapped[-1] = unwrapped[-1] + inner
            else:
                unwrapped.append(inner)
        else:
            unwrapped.append(raw)
    return "\n".join(unwrapped)


def extract_scene_line_number(clean_log: str, scene_file_name: str = "scene.py") -> int | None:
    """Extract the deepest Python or Rich traceback line number inside the user's scene file."""
    search_text = _unwrap_rich_box_lines(clean_log)
    escaped = re.escape(scene_file_name)

    candidates: list[int] = []

    # 1. Standard Python traceback: File "<path>/scene.py", line <N>
    py_pattern = re.compile(rf'File "([^"]*{escaped})", line (\d+)')
    for path_str, lineno_str in py_pattern.findall(search_text):
        if not _is_internal_manim_path(path_str):
            candidates.append(int(lineno_str))

    # 2. Rich traceback (Manim CE 0.18+): <path>/scene.py:<N> in <func>
    rich_pattern = re.compile(rf"([^\s\"'│]*{escaped}):(\d+)\s+in\s+")
    for path_str, lineno_str in rich_pattern.findall(search_text):
        if not _is_internal_manim_path(path_str):
            candidates.append(int(lineno_str))

    if candidates:
        return candidates[-1]

    # 3. Fallback: match scene.py explicitly if custom filename was passed
    if scene_file_name != "scene.py":
        return extract_scene_line_number(clean_log, scene_file_name="scene.py")

    return None


def extract_tex_log_error(tex_log_text: str) -> tuple[str | None, str | None, str]:
    """Extract the first `! ...` TeX error line and its `l.<N>` context from a TeX .log file."""
    lines = tex_log_text.splitlines()
    for idx, raw_line in enumerate(lines):
        stripped = raw_line.strip()
        if stripped.startswith("! "):
            bang_line = stripped[2:].strip()
            excerpt_lines = [raw_line.rstrip()]
            context_line: str | None = None
            for offset in range(1, 8):
                if idx + offset >= len(lines):
                    break
                nxt = lines[idx + offset].rstrip()
                excerpt_lines.append(nxt)
                if context_line is None and _TEX_LINE_CTX_RE.match(nxt.strip()):
                    context_line = nxt.strip()
                    # Also capture the next line showing what comes right after the error token
                    if idx + offset + 1 < len(lines):
                        after = lines[idx + offset + 1].rstrip()
                        if after.strip():
                            excerpt_lines.append(after)
                    break
            return bang_line, context_line, "\n".join(excerpt_lines).strip()
    return None, None, ""


def _build_latex_error(
    bang_line: str | None,
    context_line: str | None,
    tex_excerpt: str,
    line_number: int | None,
    clean_log: str,
) -> RenderError:
    lower_bang = (bang_line or "").lower()
    lower_excerpt = tex_excerpt.lower()

    if "undefined control sequence" in lower_bang:
        title = "LaTeX 公式包含未定义命令"
        suggestion = (
            "请检查公式中反斜杠命令的拼写（例如 \\frac、\\sin、\\sqrt、\\alpha），"
            "并确保使用英文反斜杠 `\\`。"
        )
    elif any(
        k in lower_bang
        for k in ("missing $", "missing {", "missing }", "extra }", "forgotten", "math mode")
    ):
        title = "LaTeX 公式括号或语法不匹配"
        suggestion = "请检查公式中的花括号 `{}`、上下标 `^` / `_` 以及 `\\left` / `\\right` 是否成对闭合。"
    elif _MISSING_STY_RE.search(bang_line or "") or _MISSING_STY_RE.search(tex_excerpt):
        sty_match = _MISSING_STY_RE.search(bang_line or "") or _MISSING_STY_RE.search(tex_excerpt)
        sty_name = sty_match.group(1) if sty_match else "相关宏包"
        title = f"缺少 LaTeX 宏包（{sty_name}）"
        suggestion = (
            "请在终端执行 `initexmf --set-config-value [MPM]AutoInstall=1` 开启 MiKTeX 静默自动装包后重试。"
        )
    elif "i can't find file" in lower_bang or "i can't find file" in lower_excerpt:
        title = "LaTeX 无法读取临时文件（常见于非 ASCII 路径）"
        suggestion = "请确保渲染工作目录为纯英文 ASCII 路径，可在「环境体检」中确认 workDir。"
    else:
        title = "LaTeX 公式编译失败"
        suggestion = "请检查 MathTex / Tex 公式语法是否正确（可在右侧 Inspector 的 KaTeX 实时预览中排查）。"

    detail_parts: list[str] = []
    if bang_line:
        detail_parts.append(f"TeX 错误：{bang_line}")
    if context_line:
        detail_parts.append(f"位置上下文：{context_line}")
    if not detail_parts:
        detail_parts.append("Manim 调用 pdflatex / dvisvgm 编译数学公式失败。")

    return RenderError(
        category="latex",
        lineNumber=line_number,
        title=title,
        detail="；".join(detail_parts),
        suggestion=suggestion,
        rawLog=_trim_raw_log(clean_log, tex_excerpt),
    )


def parse_render_error(
    raw_log: str,
    scene_file_name: str = "scene.py",
    return_code: int | None = None,
    timed_out: bool = False,
    cancelled: bool = False,
) -> RenderError:
    """Parse combined Manim stdout/stderr (and referenced TeX .log files) into RenderError."""
    clean_log = strip_ansi(raw_log or "")
    line_number = extract_scene_line_number(clean_log, scene_file_name=scene_file_name)

    # 1. Cancelled
    if cancelled:
        return RenderError(
            category="cancelled",
            lineNumber=None,
            title="渲染已取消",
            detail="当前渲染任务已取消或被更新的预览请求取代。",
            suggestion="你可以随时重新点击「渲染预览」。",
            rawLog=_trim_raw_log(clean_log),
        )

    # 2. Timeout
    if timed_out:
        lower_log = clean_log.lower()
        looks_like_tex = any(
            token in lower_log for token in ("pdflatex", "miktex", "tex", "dvisvgm", "writing ")
        )
        if looks_like_tex:
            return RenderError(
                category="timeout",
                lineNumber=line_number,
                title="渲染超时（可能卡在 LaTeX / MiKTeX 宏包下载）",
                detail="Manim 子进程在限定时间内未完成，日志停留在 LaTeX 公式编译阶段。",
                suggestion=(
                    "首次使用 MiKTeX 时可能正在下载宏包或等待确认弹窗；请执行 "
                    "`initexmf --set-config-value [MPM]AutoInstall=1` 后重试。"
                ),
                rawLog=_trim_raw_log(clean_log),
            )
        return RenderError(
            category="timeout",
            lineNumber=line_number,
            title="渲染超时",
            detail="Manim 渲染耗时超过当前画质档位的最大限制，任务已被安全终止。",
            suggestion="建议先切换为「极速草稿 360p」或「标清预览 480p」预览，或适当减少动画总时长。",
            rawLog=_trim_raw_log(clean_log),
        )

    # 3. Referenced TeX .log file or LaTeX compilation failure
    log_file_match = _LOG_FILE_RE.search(clean_log)
    if log_file_match:
        tex_log_path_str = log_file_match.group(1).strip()
        bang_line: str | None = None
        context_line: str | None = None
        tex_excerpt = ""
        try:
            tex_log_path = Path(tex_log_path_str)
            if tex_log_path.is_file():
                tex_text = tex_log_path.read_text(encoding="utf-8", errors="replace")
                bang_line, context_line, tex_excerpt = extract_tex_log_error(tex_text)
        except OSError:
            pass
        if bang_line is None:
            bang_line, context_line, tex_excerpt = extract_tex_log_error(clean_log)
        return _build_latex_error(bang_line, context_line, tex_excerpt, line_number, clean_log)

    lower_log = clean_log.lower()
    if (
        "latex error converting to dvi" in lower_log
        or "latex error converting to pdf" in lower_log
        or ("dvisvgm" in lower_log and "error" in lower_log)
    ):
        bang_line, context_line, tex_excerpt = extract_tex_log_error(clean_log)
        return _build_latex_error(bang_line, context_line, tex_excerpt, line_number, clean_log)

    # 4. Missing external tool (FileNotFoundError / WinError 2)
    if "filenotfounderror" in lower_log or "winerror 2" in lower_log or "is not recognized" in lower_log:
        for tool_key, label, fix in (
            ("ffmpeg", "FFmpeg", "请点击「环境体检」安装 FFmpeg（Windows: winget install --id Gyan.FFmpeg -e）。"),
            ("pdflatex", "LaTeX (pdflatex)", "请点击「环境体检」安装 MiKTeX，或关闭 LaTeX 积木使用基础模式。"),
            ("latex", "LaTeX", "请点击「环境体检」安装 MiKTeX，或关闭 LaTeX 积木使用基础模式。"),
            ("dvisvgm", "dvisvgm", "请点击「环境体检」确认 MiKTeX / TeX Live 完整安装并包含 dvisvgm。"),
        ):
            if tool_key in lower_log:
                return RenderError(
                    category="env",
                    lineNumber=line_number,
                    title=f"系统找不到必需工具：{label}",
                    detail=f"Manim 渲染时调用 `{tool_key}` 失败（FileNotFoundError）。",
                    suggestion=fix,
                    rawLog=_trim_raw_log(clean_log),
                )

    # 5. Extract final Python exception type & message
    exc_type: str | None = None
    exc_msg: str = ""
    for line in reversed(clean_log.splitlines()):
        stripped = line.strip()
        match = _TRACEBACK_EXC_RE.match(stripped)
        if match:
            exc_type = match.group(1)
            exc_msg = match.group(2).strip()
            break

    if exc_type in ("SyntaxError", "IndentationError", "TabError"):
        return RenderError(
            category="syntax",
            lineNumber=line_number,
            title="Python 代码存在语法或缩进错误",
            detail=f"{exc_type}: {exc_msg}" if exc_msg else exc_type,
            suggestion="请检查高亮代码行的引号、括号与缩进；若在自由编辑模式下修改过源码，可点击「恢复可视化同步」。",
            rawLog=_trim_raw_log(clean_log),
        )

    if exc_type == "NameError":
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title="Python 变量或对象名称未定义",
            detail=f"NameError: {exc_msg}",
            suggestion="请检查是否引用了已删除的对象，或函数曲线表达式中包含了未支持的函数名。",
            rawLog=_trim_raw_log(clean_log),
        )

    if exc_type == "ZeroDivisionError":
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title="数学函数计算时出现除以零",
            detail=f"ZeroDivisionError: {exc_msg}",
            suggestion="请调整函数曲线的采样区间 xRange，避开使分母为 0 的奇点（例如 1/x 避开 x=0）。",
            rawLog=_trim_raw_log(clean_log),
        )

    if exc_type == "ValueError":
        if "domain" in exc_msg.lower() or "nan" in exc_msg.lower() or "inf" in exc_msg.lower():
            return RenderError(
                category="runtime",
                lineNumber=line_number,
                title="数学函数定义域或数值范围无效",
                detail=f"ValueError: {exc_msg}",
                suggestion="请检查函数表达式的定义域（例如 sqrt(x) 或 log(x) 需保证 xRange > 0）。",
                rawLog=_trim_raw_log(clean_log),
            )
        if "latex" in exc_msg.lower() or "tex" in exc_msg.lower():
            bang_line, context_line, tex_excerpt = extract_tex_log_error(clean_log)
            return _build_latex_error(bang_line or exc_msg, context_line, tex_excerpt, line_number, clean_log)
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title="Manim 参数数值无效",
            detail=f"ValueError: {exc_msg}",
            suggestion="请检查对应积木或动画的参数设置（如坐标轴范围步长、公式分片或颜色值）。",
            rawLog=_trim_raw_log(clean_log),
        )

    if exc_type in ("TypeError", "AttributeError", "KeyError", "IndexError"):
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title=f"场景执行报错（{exc_type}）",
            detail=f"{exc_type}: {exc_msg}" if exc_msg else exc_type,
            suggestion="请点击「定位到出错积木 / 代码行」检查该对象属性及动画参数是否匹配。",
            rawLog=_trim_raw_log(clean_log),
        )

    if exc_type in ("ImportError", "ModuleNotFoundError"):
        return RenderError(
            category="env",
            lineNumber=line_number,
            title="缺少 Python 依赖模块",
            detail=f"{exc_type}: {exc_msg}",
            suggestion="请打开「环境体检」确认 Manim 虚拟环境依赖完整，或避免在自定义代码中导入未安装的第三方库。",
            rawLog=_trim_raw_log(clean_log),
        )

    # 6. Generic fallback
    non_empty = [ln.strip() for ln in clean_log.splitlines() if ln.strip()]
    tail_summary = " | ".join(non_empty[-3:]) if non_empty else f"Manim 进程异常退出（退出码 {return_code}）"
    category = "runtime" if ("traceback (most recent call last)" in lower_log or line_number) else "unknown"
    return RenderError(
        category=category,
        lineNumber=line_number,
        title="Manim 渲染失败",
        detail=tail_summary[:400],
        suggestion="请展开原始日志查看完整报错信息，并检查出错积木或公式参数。",
        rawLog=_trim_raw_log(clean_log),
    )
