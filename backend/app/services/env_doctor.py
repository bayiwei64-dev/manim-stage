"""Local environment doctor probing Python, Manim CE, FFmpeg, LaTeX, dvisvgm, and MiKTeX."""

from __future__ import annotations

import json
import platform
import re
import shutil
import subprocess
import sys
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from app.config import WorkDirs, build_subprocess_env, ensure_work_dirs
from app.i18n import DEFAULT_LANG, Lang, tr
from app.models.env import EnvCheckResponse, EnvToolsMap, ToolCheckResult, ToolStatus

_MANIM_PROBE_PREFIX = "MANIM_STAGE_PROBE::"
_MANIM_PROBE_CODE = (
    "import json\n"
    "res = {'manim': None, 'file': None, 'cairo': False, 'manimpango': False, 'errors': []}\n"
    "try:\n"
    "    import manim\n"
    "    res['manim'] = getattr(manim, '__version__', 'unknown')\n"
    "    res['file'] = getattr(manim, '__file__', None)\n"
    "except Exception as exc:\n"
    "    res['errors'].append(f'manim: {exc}')\n"
    "try:\n"
    "    import cairo\n"
    "    res['cairo'] = True\n"
    "except Exception as exc:\n"
    "    res['errors'].append(f'cairo: {exc}')\n"
    "try:\n"
    "    import manimpango\n"
    "    res['manimpango'] = True\n"
    "except Exception as exc:\n"
    "    res['errors'].append(f'manimpango: {exc}')\n"
    "print('MANIM_STAGE_PROBE::' + json.dumps(res, ensure_ascii=False))\n"
)


def _first_non_empty_line(text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped:
            return stripped
    return ""


def _parse_version_token(text: str) -> str | None:
    """Extract a clean version token from tool --version output."""
    first = _first_non_empty_line(text)
    if not first:
        return None
    ffmpeg_match = re.search(r"ffmpeg\s+version\s+([^\s]+)", first, re.IGNORECASE)
    if ffmpeg_match:
        return ffmpeg_match.group(1)
    ver_match = re.search(r"(\d+\.\d+(?:\.\d+)*(?:[-+.\w]*)?)", first)
    if ver_match:
        return ver_match.group(1)
    return first[:64]


def _default_run_probe(
    cmd: list[str],
    env: dict[str, str],
    timeout: float = 12.0,
) -> tuple[int, str, str]:
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    try:
        completed = subprocess.run(
            cmd,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            env=env,
            creationflags=creationflags,
        )
        return completed.returncode, completed.stdout or "", completed.stderr or ""
    except FileNotFoundError as exc:
        return 127, "", str(exc)
    except subprocess.TimeoutExpired:
        return 124, "", f"Probe timed out ({timeout:.0f}s)"
    except OSError as exc:
        return 1, "", str(exc)


def _os_fix_command(tool: str, os_name: str) -> str:
    if tool == "manim":
        return "pip install manim"
    if tool == "ffmpeg":
        if os_name == "Windows":
            return "winget install --id Gyan.FFmpeg -e"
        if os_name == "Darwin":
            return "brew install ffmpeg"
        return "sudo apt install ffmpeg"
    if tool in ("latex", "dvisvgm"):
        if os_name == "Windows":
            return "winget install --id MiKTeX.MiKTeX -e"
        if os_name == "Darwin":
            return "brew install --cask mactex-no-gui"
        return "sudo apt install texlive-latex-base texlive-latex-extra dvisvgm"
    return ""


@dataclass(frozen=True, slots=True)
class _ToolFact:
    name_en: str
    name_zh: str
    status: ToolStatus
    version: str | None
    path: str | None
    detail_en: str
    detail_zh: str
    fix_command: str | None

    def localize(self, lang: Lang) -> ToolCheckResult:
        return ToolCheckResult(
            name=tr(lang, self.name_en, self.name_zh),
            status=self.status,
            version=self.version,
            path=self.path,
            detail=tr(lang, self.detail_en, self.detail_zh),
            fixCommand=self.fix_command,
        )


@dataclass(frozen=True, slots=True)
class _ProbeSnapshot:
    ready_for_basic: bool
    ready_for_latex: bool
    work_dir: str
    work_dir_ascii_ok: bool
    platform_name: str
    python: _ToolFact
    manim: _ToolFact
    ffmpeg: _ToolFact
    latex: _ToolFact
    dvisvgm: _ToolFact
    miktex_auto_install: _ToolFact

    def to_response(self, lang: Lang) -> EnvCheckResponse:
        return EnvCheckResponse(
            readyForBasic=self.ready_for_basic,
            readyForLatex=self.ready_for_latex,
            workDir=self.work_dir,
            workDirAsciiOk=self.work_dir_ascii_ok,
            platform=self.platform_name,
            tools=EnvToolsMap(
                python=self.python.localize(lang),
                manim=self.manim.localize(lang),
                ffmpeg=self.ffmpeg.localize(lang),
                latex=self.latex.localize(lang),
                dvisvgm=self.dvisvgm.localize(lang),
                miktexAutoInstall=self.miktex_auto_install.localize(lang),
            ),
        )


class EnvDoctor:
    """Thread-safe local dependency inspector with caching and bilingual (`en`/`zh`) rendering."""

    def __init__(
        self,
        work_dirs_provider: Callable[[], WorkDirs] = ensure_work_dirs,
        run_probe: Callable[[list[str], dict[str, str], float], tuple[int, str, str]]
        | None = None,
        which_fn: Callable[[str, str | None], str | None] | None = None,
        platform_name: str | None = None,
    ) -> None:
        self._work_dirs_provider = work_dirs_provider
        self._run_probe = run_probe or _default_run_probe
        self._which_fn = which_fn or (lambda cmd, path: shutil.which(cmd, path=path))
        self._platform_name = platform_name or platform.system()
        self._lock = threading.Lock()
        self._snapshot: _ProbeSnapshot | None = None

    def clear_cache(self) -> None:
        """Clear cached environment snapshot so the next check probes fresh tool paths."""
        with self._lock:
            self._snapshot = None

    def check(self, refresh: bool = False, lang: Lang = DEFAULT_LANG) -> EnvCheckResponse:
        with self._lock:
            snapshot = self._snapshot

        if snapshot is None or refresh:
            snapshot = self._probe_all()
            with self._lock:
                self._snapshot = snapshot

        return snapshot.to_response(lang)

    def get_manim_version(self) -> str:
        status = self.check(refresh=False, lang=DEFAULT_LANG)
        return status.tools.manim.version or "unknown"

    def _probe_all(self) -> _ProbeSnapshot:
        work_dirs = self._work_dirs_provider()
        env = build_subprocess_env()
        search_path = env.get("PATH", "")
        os_name = self._platform_name

        python_fact = self._check_python()
        manim_fact = self._check_manim(env, os_name)
        ffmpeg_fact = self._check_ffmpeg(env, search_path, os_name)
        latex_fact = self._check_latex(env, search_path, os_name)
        dvisvgm_fact = self._check_dvisvgm(env, search_path, os_name)
        miktex_fact = self._check_miktex_auto_install(env, search_path, os_name)

        ready_for_basic = (
            python_fact.status == "ok"
            and manim_fact.status == "ok"
            and ffmpeg_fact.status in ("ok", "warning")
            and ffmpeg_fact.path is not None
        )
        ready_for_latex = (
            ready_for_basic
            and latex_fact.status == "ok"
            and dvisvgm_fact.status == "ok"
            and work_dirs.ascii_ok
        )

        return _ProbeSnapshot(
            ready_for_basic=ready_for_basic,
            ready_for_latex=ready_for_latex,
            work_dir=str(work_dirs.root),
            work_dir_ascii_ok=work_dirs.ascii_ok,
            platform_name=os_name,
            python=python_fact,
            manim=manim_fact,
            ffmpeg=ffmpeg_fact,
            latex=latex_fact,
            dvisvgm=dvisvgm_fact,
            miktex_auto_install=miktex_fact,
        )

    def _check_python(self) -> _ToolFact:
        version = platform.python_version()
        exe_path = str(Path(sys.executable).resolve())
        major, minor = sys.version_info[:2]
        if (major, minor) >= (3, 11):
            return _ToolFact(
                name_en="Python",
                name_zh="Python",
                status="ok",
                version=version,
                path=exe_path,
                detail_en=f"Python {version} is ready",
                detail_zh=f"Python {version} 运行正常",
                fix_command=None,
            )
        return _ToolFact(
            name_en="Python",
            name_zh="Python",
            status="warning",
            version=version,
            path=exe_path,
            detail_en=f"Running Python {version}; Python 3.11 or 3.12 is recommended for Manim CE",
            detail_zh=f"当前 Python 版本为 {version}，建议使用 Python 3.11 或 3.12 以获得最佳 Manim 兼容性",
            fix_command="python3 -m venv .venv",
        )

    def _check_manim(self, env: dict[str, str], os_name: str) -> _ToolFact:
        rc, stdout, stderr = self._run_probe(
            [sys.executable, "-c", _MANIM_PROBE_CODE],
            env,
            18.0,
        )
        payload: dict | None = None
        for line in stdout.splitlines():
            if line.startswith(_MANIM_PROBE_PREFIX):
                try:
                    payload = json.loads(line[len(_MANIM_PROBE_PREFIX) :])
                except json.JSONDecodeError:
                    payload = None
                break

        fix_cmd = _os_fix_command("manim", os_name)
        if payload is None:
            detail_hint = _first_non_empty_line(stderr or stdout) or f"exit code {rc}"
            return _ToolFact(
                name_en="Manim CE",
                name_zh="Manim CE",
                status="missing",
                version=None,
                path=None,
                detail_en=f"Manim CE not detected ({detail_hint})",
                detail_zh=f"未能检测到 Manim CE（{detail_hint}）",
                fix_command=fix_cmd,
            )

        manim_ver = payload.get("manim")
        manim_file = payload.get("file")
        cairo_ok = bool(payload.get("cairo"))
        pango_ok = bool(payload.get("manimpango"))
        errors = payload.get("errors") or []

        if not manim_ver:
            return _ToolFact(
                name_en="Manim CE",
                name_zh="Manim CE",
                status="missing",
                version=None,
                path=None,
                detail_en="Manim CE is not installed in the current Python environment",
                detail_zh="当前 Python 虚拟环境尚未安装 Manim CE",
                fix_command=fix_cmd,
            )

        if cairo_ok and pango_ok:
            return _ToolFact(
                name_en="Manim CE",
                name_zh="Manim CE",
                status="ok",
                version=str(manim_ver),
                path=str(manim_file) if manim_file else None,
                detail_en=f"Manim Community v{manim_ver} ready (Cairo and ManimPango available)",
                detail_zh=f"Manim Community v{manim_ver} 就绪（Cairo 与 ManimPango 均可用）",
                fix_command=None,
            )

        missing_libs: list[str] = []
        if not cairo_ok:
            missing_libs.append("cairo")
        if not pango_ok:
            missing_libs.append("manimpango")
        err_suffix = f" ({'; '.join(str(e) for e in errors[:2])})" if errors else ""
        return _ToolFact(
            name_en="Manim CE",
            name_zh="Manim CE",
            status="warning",
            version=str(manim_ver),
            path=str(manim_file) if manim_file else None,
            detail_en=f"Manim v{manim_ver} found, but graphics dependencies failed: {', '.join(missing_libs)}{err_suffix}",
            detail_zh=f"已安装 Manim v{manim_ver}，但图形依赖异常：{', '.join(missing_libs)}{err_suffix}",
            fix_command=fix_cmd,
        )

    def _check_ffmpeg(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> _ToolFact:
        ffmpeg_path = self._which_fn("ffmpeg", search_path)
        ffprobe_path = self._which_fn("ffprobe", search_path)
        fix_cmd = _os_fix_command("ffmpeg", os_name)

        if not ffmpeg_path:
            return _ToolFact(
                name_en="FFmpeg",
                name_zh="FFmpeg",
                status="missing",
                version=None,
                path=None,
                detail_en="FFmpeg not detected (required to encode MP4/WebM/GIF outputs)",
                detail_zh="未检测到 FFmpeg（合成 MP4/WebM/GIF 视频必需）",
                fix_command=fix_cmd,
            )

        rc, stdout, stderr = self._run_probe([ffmpeg_path, "-version"], env, 8.0)
        version = _parse_version_token(stdout or stderr)
        if rc != 0:
            err_line = _first_non_empty_line(stderr or stdout) or f"exit code {rc}"
            return _ToolFact(
                name_en="FFmpeg",
                name_zh="FFmpeg",
                status="warning",
                version=version,
                path=ffmpeg_path,
                detail_en=f"FFmpeg found but returned an error: {err_line}",
                detail_zh=f"发现 FFmpeg 但执行异常：{err_line}",
                fix_command=fix_cmd,
            )

        if not ffprobe_path:
            return _ToolFact(
                name_en="FFmpeg",
                name_zh="FFmpeg",
                status="warning",
                version=version,
                path=ffmpeg_path,
                detail_en=f"FFmpeg {version or ''} is available, but ffprobe was not found".strip(),
                detail_zh=f"FFmpeg {version or ''} 可用，但未检测到配套的 ffprobe",
                fix_command=fix_cmd,
            )

        return _ToolFact(
            name_en="FFmpeg",
            name_zh="FFmpeg",
            status="ok",
            version=version,
            path=ffmpeg_path,
            detail_en=f"FFmpeg {version or ''} and ffprobe are ready".strip(),
            detail_zh=f"FFmpeg {version or ''} 与 ffprobe 均已就绪",
            fix_command=None,
        )

    def _check_latex(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> _ToolFact:
        pdflatex_path = self._which_fn("pdflatex", search_path)
        fix_cmd = _os_fix_command("latex", os_name)

        if not pdflatex_path:
            return _ToolFact(
                name_en="LaTeX (pdflatex)",
                name_zh="LaTeX (pdflatex)",
                status="missing",
                version=None,
                path=None,
                detail_en="pdflatex not found; basic mode (Text, curves, geometry) still works, LaTeX is only required for MathTex",
                detail_zh="未检测到 pdflatex；基础模式（文字、坐标曲线、几何积木）仍可正常渲染，MathTex 公式需要安装 LaTeX",
                fix_command=fix_cmd,
            )

        rc, stdout, stderr = self._run_probe([pdflatex_path, "--version"], env, 8.0)
        first_line = _first_non_empty_line(stdout or stderr)
        version = _parse_version_token(first_line)
        if rc != 0:
            err_line = first_line or f"exit code {rc}"
            return _ToolFact(
                name_en="LaTeX (pdflatex)",
                name_zh="LaTeX (pdflatex)",
                status="warning",
                version=version,
                path=pdflatex_path,
                detail_en=f"pdflatex detected but self-check failed: {err_line}",
                detail_zh=f"检测到 pdflatex 但自检返回异常：{err_line}",
                fix_command=fix_cmd,
            )

        return _ToolFact(
            name_en="LaTeX (pdflatex)",
            name_zh="LaTeX (pdflatex)",
            status="ok",
            version=first_line[:80] if first_line else version,
            path=pdflatex_path,
            detail_en="pdflatex is ready for MathTex / Tex formula typesetting",
            detail_zh="pdflatex 可用，支持 MathTex / Tex 数学公式排版",
            fix_command=None,
        )

    def _check_dvisvgm(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> _ToolFact:
        dvisvgm_path = self._which_fn("dvisvgm", search_path)
        fix_cmd = _os_fix_command("dvisvgm", os_name)

        if not dvisvgm_path:
            return _ToolFact(
                name_en="dvisvgm",
                name_zh="dvisvgm",
                status="missing",
                version=None,
                path=None,
                detail_en="dvisvgm not found (required by Manim to convert LaTeX DVI to SVG)",
                detail_zh="未检测到 dvisvgm（Manim 将 LaTeX 公式转换为矢量路径必需）",
                fix_command=fix_cmd,
            )

        rc, stdout, stderr = self._run_probe([dvisvgm_path, "--version"], env, 8.0)
        version = _parse_version_token(stdout or stderr)
        if rc != 0:
            err_line = _first_non_empty_line(stderr or stdout) or f"exit code {rc}"
            return _ToolFact(
                name_en="dvisvgm",
                name_zh="dvisvgm",
                status="warning",
                version=version,
                path=dvisvgm_path,
                detail_en=f"dvisvgm found but returned an error: {err_line}",
                detail_zh=f"检测到 dvisvgm 但执行异常：{err_line}",
                fix_command=fix_cmd,
            )

        return _ToolFact(
            name_en="dvisvgm",
            name_zh="dvisvgm",
            status="ok",
            version=version,
            path=dvisvgm_path,
            detail_en=f"dvisvgm {version or ''} is ready".strip(),
            detail_zh=f"dvisvgm {version or ''} 就绪",
            fix_command=None,
        )

    def _check_miktex_auto_install(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> _ToolFact:
        if os_name != "Windows":
            return _ToolFact(
                name_en="MiKTeX Auto-Install",
                name_zh="MiKTeX 自动装包",
                status="na",
                version=None,
                path=None,
                detail_en="Applicable only to Windows MiKTeX installations",
                detail_zh="仅适用于 Windows MiKTeX 环境",
                fix_command=None,
            )

        initexmf_path = self._which_fn("initexmf", search_path)
        if not initexmf_path:
            return _ToolFact(
                name_en="MiKTeX Auto-Install",
                name_zh="MiKTeX 自动装包",
                status="na",
                version=None,
                path=None,
                detail_en="MiKTeX not detected (not applicable when using TeX Live or TinyTeX)",
                detail_zh="未检测到 MiKTeX（若未安装或使用 TeX Live / TinyTeX 可忽略）",
                fix_command=None,
            )

        rc, stdout, stderr = self._run_probe(
            [initexmf_path, "--show-config-value=[MPM]AutoInstall"],
            env,
            8.0,
        )
        raw_value = _first_non_empty_line(stdout).lower()
        fix_cmd = "initexmf --set-config-value [MPM]AutoInstall=1"

        if rc != 0:
            err_line = _first_non_empty_line(stderr) or f"exit code {rc}"
            return _ToolFact(
                name_en="MiKTeX Auto-Install",
                name_zh="MiKTeX 自动装包",
                status="warning",
                version=None,
                path=initexmf_path,
                detail_en=f"Unable to read MiKTeX AutoInstall config: {err_line}",
                detail_zh=f"无法读取 MiKTeX AutoInstall 配置：{err_line}",
                fix_command=fix_cmd,
            )

        if raw_value in ("1", "t", "true", "yes"):
            return _ToolFact(
                name_en="MiKTeX Auto-Install",
                name_zh="MiKTeX 自动装包",
                status="ok",
                version=raw_value,
                path=initexmf_path,
                detail_en="Silent package auto-install is enabled (AutoInstall=1); headless renders will not hang",
                detail_zh="已开启静默自动装包（AutoInstall=1），渲染公式时不会弹窗卡死",
                fix_command=None,
            )

        if raw_value in ("0", "f", "false", "no"):
            return _ToolFact(
                name_en="MiKTeX Auto-Install",
                name_zh="MiKTeX 自动装包",
                status="warning",
                version=raw_value,
                path=initexmf_path,
                detail_en="Package auto-install is disabled (AutoInstall=0); missing LaTeX packages will fail instead of installing automatically",
                detail_zh="当前关闭了自动装包（AutoInstall=0），不会弹窗卡死，但首次缺少宏包时会报错",
                fix_command=fix_cmd,
            )

        return _ToolFact(
            name_en="MiKTeX Auto-Install",
            name_zh="MiKTeX 自动装包",
            status="warning",
            version=raw_value or "ask",
            path=initexmf_path,
            detail_en="MiKTeX is set to interactive prompt mode, which can hang headless renders; enable silent auto-install",
            detail_zh="当前为弹窗询问模式，后台渲染缺宏包时可能卡死，建议开启静默自动装包",
            fix_command=fix_cmd,
        )
