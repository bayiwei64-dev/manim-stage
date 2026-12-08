"""Structured parser turning raw Manim/Python/LaTeX output into bilingual (`en`/`zh`) errors."""

from __future__ import annotations

import re
from pathlib import Path

from app.i18n import DEFAULT_LANG, Lang, tr
from app.models.error import RenderError

_ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")
_LOG_FILE_RE = re.compile(
    r"See\s+(?:log\s+output\s+above\s+or\s+)?(?:the\s+)?log\s+file:\s*[\r\n]*\s*[\"']?([^\r\n\"']+?\.log)[\"']?",
    re.IGNORECASE,
)
_TEX_LINE_CTX_RE = re.compile(r"^l\.(\d+)\s*(.*)$")
_MISSING_STY_RE = re.compile(r"File\s+[`']([^`']+\.sty)['`]\s+not\s+found", re.IGNORECASE)
_TRACEBACK_EXC_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception)):\s*(.*)$")

_MAX_RAW_LOG_CHARS = 16_000


def strip_ansi(text: str) -> str:
    """Remove ANSI escape sequences from console logs."""
    return _ANSI_RE.sub("", text)


def _trim_raw_log(text: str, extra_section: str = "", lang: Lang = DEFAULT_LANG) -> str:
    combined = text.strip()
    if extra_section:
        header = tr(lang, "--- TeX Log Excerpt ---", "--- TeX Log 摘录 ---")
        combined = f"{combined}\n\n{header}\n{extra_section}".strip()
    if len(combined) <= _MAX_RAW_LOG_CHARS:
        return combined
    prefix = tr(
        lang,
        "...(log truncated; showing tail)...",
        "...(日志过长已截断前半部分)...",
    )
    return prefix + "\n" + combined[-_MAX_RAW_LOG_CHARS:]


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
            if (
                unwrapped
                and inner
                and (
                    inner.startswith(":")
                    or (
                        unwrapped[-1].endswith(("\\", "/"))
                        and not inner.startswith(">")
                        and not re.match(r"^\d+\s", inner)
                    )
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

    py_pattern = re.compile(rf'File "([^"]*{escaped})", line (\d+)')
    for path_str, lineno_str in py_pattern.findall(search_text):
        if not _is_internal_manim_path(path_str):
            candidates.append(int(lineno_str))

    rich_pattern = re.compile(rf"([^\s\"'│]*{escaped}):(\d+)\s+in\s+")
    for path_str, lineno_str in rich_pattern.findall(search_text):
        if not _is_internal_manim_path(path_str):
            candidates.append(int(lineno_str))

    if candidates:
        return candidates[-1]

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
    lang: Lang,
) -> RenderError:
    lower_bang = (bang_line or "").lower()
    lower_excerpt = tex_excerpt.lower()

    if (
        "package inputenc error" in lower_bang
        or "unicode character" in lower_bang
        or "invalid utf-8" in lower_bang
        or "package inputenc error" in lower_excerpt
        or "unicode character" in lower_excerpt
        or "invalid utf-8" in lower_excerpt
    ):
        title = tr(
            lang,
            "Unsupported Unicode or CJK characters in MathTex",
            "MathTex 公式包含不支持的中文或 Unicode 字符",
        )
        suggestion = tr(
            lang,
            "pdflatex cannot compile CJK or non-ASCII text inside MathTex; use a Text block for Chinese/Unicode labels and keep MathTex formulas pure ASCII LaTeX.",
            "pdflatex 不支持在 MathTex 中直接编译中文或非 ASCII 字符；请改用「文字 (Text)」积木显示中文标签，MathTex 公式仅保留纯英文 LaTeX 语法。",
        )
    elif "undefined control sequence" in lower_bang:
        title = tr(lang, "Undefined LaTeX command", "LaTeX 公式包含未定义命令")
        suggestion = tr(
            lang,
            "Check backslash command spelling (e.g. \\frac, \\sin, \\sqrt, \\alpha) and ensure required LaTeX packages are installed.",
            "请检查公式中反斜杠命令的拼写（例如 \\frac、\\sin、\\sqrt、\\alpha），并确保使用英文反斜杠 `\\`。",
        )
    elif any(
        k in lower_bang
        for k in ("missing $", "missing {", "missing }", "extra }", "forgotten", "math mode")
    ):
        title = tr(lang, "Mismatched LaTeX braces or syntax", "LaTeX 公式括号或语法不匹配")
        suggestion = tr(
            lang,
            "Verify that braces `{}`, scripts `^`/`_`, and `\\left`/`\\right` pairs are balanced.",
            "请检查公式中的花括号 `{}`、上下标 `^` / `_` 以及 `\\left` / `\\right` 是否成对闭合。",
        )
    elif _MISSING_STY_RE.search(bang_line or "") or _MISSING_STY_RE.search(tex_excerpt):
        sty_match = _MISSING_STY_RE.search(bang_line or "") or _MISSING_STY_RE.search(tex_excerpt)
        sty_name = sty_match.group(1) if sty_match else tr(lang, "package", "相关宏包")
        title = tr(lang, f"Missing LaTeX package ({sty_name})", f"缺少 LaTeX 宏包（{sty_name}）")
        suggestion = tr(
            lang,
            "Install the missing .sty package via tlmgr (TeX Live) or enable MiKTeX auto-install with `initexmf --set-config-value [MPM]AutoInstall=1`.",
            "请通过 tlmgr 安装缺失宏包，或执行 `initexmf --set-config-value [MPM]AutoInstall=1` 开启 MiKTeX 静默自动装包后重试。",
        )
    elif "i can't find file" in lower_bang or "i can't find file" in lower_excerpt:
        title = tr(
            lang,
            "LaTeX could not read temporary file (often caused by non-ASCII paths)",
            "LaTeX 无法读取临时文件（常见于非 ASCII 路径）",
        )
        suggestion = tr(
            lang,
            "Confirm in Env Doctor that workDir is a pure ASCII path.",
            "请确保渲染工作目录为纯英文 ASCII 路径，可在「环境体检」中确认 workDir。",
        )
    else:
        title = tr(lang, "LaTeX compilation failed", "LaTeX 公式编译失败")
        suggestion = tr(
            lang,
            "Review the MathTex / Tex formula syntax using the live KaTeX preview in the Inspector.",
            "请检查 MathTex / Tex 公式语法是否正确（可在右侧 Inspector 的 KaTeX 实时预览中排查）。",
        )

    detail_parts: list[str] = []
    if bang_line:
        detail_parts.append(tr(lang, f"TeX error: {bang_line}", f"TeX 错误：{bang_line}"))
    if context_line:
        detail_parts.append(tr(lang, f"Context: {context_line}", f"位置上下文：{context_line}"))
    if not detail_parts:
        detail_parts.append(
            tr(
                lang,
                "Manim failed to compile the math formula via pdflatex / dvisvgm.",
                "Manim 调用 pdflatex / dvisvgm 编译数学公式失败。",
            )
        )

    sep = "；" if lang == "zh" else "; "
    return RenderError(
        category="latex",
        lineNumber=line_number,
        title=title,
        detail=sep.join(detail_parts),
        suggestion=suggestion,
        rawLog=_trim_raw_log(clean_log, tex_excerpt, lang=lang),
    )


def parse_render_error(
    raw_log: str,
    scene_file_name: str = "scene.py",
    return_code: int | None = None,
    timed_out: bool = False,
    cancelled: bool = False,
    lang: Lang = DEFAULT_LANG,
) -> RenderError:
    """Parse combined Manim stdout/stderr (and referenced TeX .log files) into RenderError."""
    clean_log = strip_ansi(raw_log or "")
    line_number = extract_scene_line_number(clean_log, scene_file_name=scene_file_name)

    # 1. Cancelled
    if cancelled:
        return RenderError(
            category="cancelled",
            lineNumber=None,
            title=tr(lang, "Render cancelled", "渲染已取消"),
            detail=tr(
                lang,
                "The render job was cancelled or superseded by a newer preview request.",
                "当前渲染任务已取消或被更新的预览请求取代。",
            ),
            suggestion=tr(
                lang,
                "You can start a new render at any time.",
                "你可以随时重新点击「渲染预览」。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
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
                title=tr(
                    lang,
                    "Render timed out during LaTeX / MiKTeX compilation",
                    "渲染超时（可能卡在 LaTeX / MiKTeX 宏包下载）",
                ),
                detail=tr(
                    lang,
                    "The Manim subprocess exceeded its time limit while compiling LaTeX formulas.",
                    "Manim 子进程在限定时间内未完成，日志停留在 LaTeX 公式编译阶段。",
                ),
                suggestion=tr(
                    lang,
                    "MiKTeX may be waiting for package installation or an interactive prompt; run `initexmf --set-config-value [MPM]AutoInstall=1` and retry.",
                    "首次使用 MiKTeX 时可能正在下载宏包或等待确认弹窗；请执行 `initexmf --set-config-value [MPM]AutoInstall=1` 后重试。",
                ),
                rawLog=_trim_raw_log(clean_log, lang=lang),
            )
        return RenderError(
            category="timeout",
            lineNumber=line_number,
            title=tr(lang, "Render timed out", "渲染超时"),
            detail=tr(
                lang,
                "Manim exceeded the maximum render duration for the selected quality preset and was terminated cleanly.",
                "Manim 渲染耗时超过当前画质档位的最大限制，任务已被安全终止。",
            ),
            suggestion=tr(
                lang,
                "Try switching to Draft (360p) or Preview (480p), or preview a single timeline step.",
                "建议先切换为「极速草稿 360p」或「标清预览 480p」，或使用单步快速预览。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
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
        return _build_latex_error(
            bang_line, context_line, tex_excerpt, line_number, clean_log, lang
        )

    lower_log = clean_log.lower()
    if (
        "latex error converting to dvi" in lower_log
        or "latex error converting to pdf" in lower_log
        or ("dvisvgm" in lower_log and "error" in lower_log)
    ):
        bang_line, context_line, tex_excerpt = extract_tex_log_error(clean_log)
        return _build_latex_error(
            bang_line, context_line, tex_excerpt, line_number, clean_log, lang
        )

    # 4. Missing external tool (FileNotFoundError / WinError 2)
    if (
        "filenotfounderror" in lower_log
        or "winerror 2" in lower_log
        or "is not recognized" in lower_log
    ):
        for tool_key, label, fix_en, fix_zh in (
            (
                "ffmpeg",
                "FFmpeg",
                "Open Env Doctor and install FFmpeg (Windows: winget install --id Gyan.FFmpeg -e).",
                "请点击「环境体检」安装 FFmpeg（Windows: winget install --id Gyan.FFmpeg -e）。",
            ),
            (
                "pdflatex",
                "LaTeX (pdflatex)",
                "Open Env Doctor to install TeX Live / MiKTeX, or use no-LaTeX blocks.",
                "请点击「环境体检」安装 TeX Live / MiKTeX，或关闭 LaTeX 积木使用基础模式。",
            ),
            (
                "latex",
                "LaTeX",
                "Open Env Doctor to install TeX Live / MiKTeX, or use no-LaTeX blocks.",
                "请点击「环境体检」安装 TeX Live / MiKTeX，或关闭 LaTeX 积木使用基础模式。",
            ),
            (
                "dvisvgm",
                "dvisvgm",
                "Open Env Doctor to verify that your TeX installation includes dvisvgm.",
                "请点击「环境体检」确认 TeX Live / MiKTeX 完整安装并包含 dvisvgm。",
            ),
        ):
            if tool_key in lower_log:
                return RenderError(
                    category="env",
                    lineNumber=line_number,
                    title=tr(
                        lang, f"Required tool not found: {label}", f"系统找不到必需工具：{label}"
                    ),
                    detail=tr(
                        lang,
                        f"Manim failed to invoke `{tool_key}` (FileNotFoundError).",
                        f"Manim 渲染时调用 `{tool_key}` 失败（FileNotFoundError）。",
                    ),
                    suggestion=tr(lang, fix_en, fix_zh),
                    rawLog=_trim_raw_log(clean_log, lang=lang),
                )

    # 4b. Corrupted Manim partial_movie_files / PyAV container read error
    if (
        "invaliddataerror" in lower_log
        or "invalid data found when processing input" in lower_log
        or "moov atom not found" in lower_log
        or ("partial_movie_files" in lower_log and "error" in lower_log)
    ):
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title=tr(
                lang,
                "Corrupted Manim partial movie cache",
                "Manim 局部渲染缓存损坏",
            ),
            detail=tr(
                lang,
                "Manim failed to read a truncated or corrupted file in partial_movie_files (InvalidDataError).",
                "Manim 读取 partial_movie_files 中的局部视频缓存失败（可能因上次渲染中途被中断导致文件损坏）。",
            ),
            suggestion=tr(
                lang,
                "Enable 'Bypass Cache' for a clean rebuild, or open Env Doctor and click 'Clear Cache' to purge stale partial files.",
                "请开启「跳过缓存」重新渲染，或在顶部「环境体检」中点击「清理缓存」以清除损坏的局部视频文件。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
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
            title=tr(lang, "Python syntax or indentation error", "Python 代码存在语法或缩进错误"),
            detail=f"{exc_type}: {exc_msg}" if exc_msg else exc_type,
            suggestion=tr(
                lang,
                "Inspect quotes, brackets, and indentation at the highlighted line, or restore visual sync.",
                "请检查高亮代码行的引号、括号与缩进；若在自由编辑模式下修改过源码，可点击「恢复可视化同步」。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
        )

    if exc_type == "NameError":
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title=tr(lang, "Undefined Python variable or symbol", "Python 变量或对象名称未定义"),
            detail=f"NameError: {exc_msg}",
            suggestion=tr(
                lang,
                "Check whether an animation references a deleted object or an unsupported function name.",
                "请检查是否引用了已删除的对象，或函数曲线表达式中包含了未支持的函数名。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
        )

    if exc_type == "ZeroDivisionError":
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title=tr(lang, "Division by zero in math expression", "数学函数计算时出现除以零"),
            detail=f"ZeroDivisionError: {exc_msg}",
            suggestion=tr(
                lang,
                "Adjust the function curve xRange to avoid singularities where the denominator is zero (e.g. x=0 for 1/x).",
                "请调整函数曲线的采样区间 xRange，避开使分母为 0 的奇点（例如 1/x 避开 x=0）。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
        )

    if exc_type == "ValueError":
        if "domain" in exc_msg.lower() or "nan" in exc_msg.lower() or "inf" in exc_msg.lower():
            return RenderError(
                category="runtime",
                lineNumber=line_number,
                title=tr(
                    lang, "Invalid math domain or numeric range", "数学函数定义域或数值范围无效"
                ),
                detail=f"ValueError: {exc_msg}",
                suggestion=tr(
                    lang,
                    "Verify the function domain (for example, sqrt(x) or log(x) requires xRange > 0).",
                    "请检查函数表达式的定义域（例如 sqrt(x) 或 log(x) 需保证 xRange > 0）。",
                ),
                rawLog=_trim_raw_log(clean_log, lang=lang),
            )
        if "latex" in exc_msg.lower() or "tex" in exc_msg.lower():
            bang_line, context_line, tex_excerpt = extract_tex_log_error(clean_log)
            return _build_latex_error(
                bang_line or exc_msg, context_line, tex_excerpt, line_number, clean_log, lang
            )
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title=tr(lang, "Invalid Manim parameter value", "Manim 参数数值无效"),
            detail=f"ValueError: {exc_msg}",
            suggestion=tr(
                lang,
                "Check object or animation parameters such as axis step ranges, isolated substrings, or colors.",
                "请检查对应积木或动画的参数设置（如坐标轴范围步长、公式分片或颜色值）。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
        )

    if exc_type in ("TypeError", "AttributeError", "KeyError", "IndexError"):
        return RenderError(
            category="runtime",
            lineNumber=line_number,
            title=tr(lang, f"Scene runtime error ({exc_type})", f"场景执行报错（{exc_type}）"),
            detail=f"{exc_type}: {exc_msg}" if exc_msg else exc_type,
            suggestion=tr(
                lang,
                "Click Locate Faulty Block / Line to inspect the failing object or animation properties.",
                "请点击「定位到出错积木 / 代码行」检查该对象属性及动画参数是否匹配。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
        )

    if exc_type in ("ImportError", "ModuleNotFoundError"):
        return RenderError(
            category="env",
            lineNumber=line_number,
            title=tr(lang, "Missing Python module", "缺少 Python 依赖模块"),
            detail=f"{exc_type}: {exc_msg}",
            suggestion=tr(
                lang,
                "Check Env Doctor to ensure the backend Python environment has all required packages.",
                "请打开「环境体检」确认 Manim 虚拟环境依赖完整，或避免在自定义代码中导入未安装的第三方库。",
            ),
            rawLog=_trim_raw_log(clean_log, lang=lang),
        )

    # 6. Generic fallback
    non_empty = [ln.strip() for ln in clean_log.splitlines() if ln.strip()]
    tail_summary = (
        " | ".join(non_empty[-3:])
        if non_empty
        else tr(
            lang,
            f"Manim process exited unexpectedly (exit code {return_code})",
            f"Manim 进程异常退出（退出码 {return_code}）",
        )
    )
    category = (
        "runtime"
        if ("traceback (most recent call last)" in lower_log or line_number)
        else "unknown"
    )
    return RenderError(
        category=category,
        lineNumber=line_number,
        title=tr(lang, "Manim render failed", "Manim 渲染失败"),
        detail=tail_summary[:400],
        suggestion=tr(
            lang,
            "Expand the raw log to inspect the full traceback and check the highlighted object or formula.",
            "请展开原始日志查看完整报错信息，并检查出错积木或公式参数。",
        ),
        rawLog=_trim_raw_log(clean_log, lang=lang),
    )
