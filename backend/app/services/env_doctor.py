"""Local environment doctor probing Python, Manim CE, FFmpeg, LaTeX, dvisvgm, and MiKTeX."""

from __future__ import annotations

import json
import platform
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path
from typing import Callable

from app.config import WorkDirs, build_subprocess_env, ensure_work_dirs
from app.models.env import EnvCheckResponse, EnvToolsMap, ToolCheckResult

_MANIM_PROBE_PREFIX = "MANIM_STUDIO_PROBE::"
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
    "print('MANIM_STUDIO_PROBE::' + json.dumps(res, ensure_ascii=False))\n"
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
    # ffmpeg version 7.1-essentials_build... or n7.1...
    ffmpeg_match = re.search(r"ffmpeg\s+version\s+([^\s]+)", first, re.IGNORECASE)
    if ffmpeg_match:
        return ffmpeg_match.group(1)
    # Generic semver/date version number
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
        return 124, "", f"命令检测超时 ({timeout:.0f}s)"
    except OSError as exc:
        return 1, "", str(exc)


def _os_fix_command(tool: str, os_name: str) -> str:
    if tool == "manim":
        return "uv pip install manim"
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


class EnvDoctor:
    """Thread-safe local dependency inspector with caching and explicit refresh support."""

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
        self._cached: EnvCheckResponse | None = None

    def check(self, refresh: bool = False) -> EnvCheckResponse:
        with self._lock:
            if self._cached is not None and not refresh:
                return self._cached

        result = self._probe_all()
        with self._lock:
            self._cached = result
        return result

    def get_manim_version(self) -> str:
        status = self.check(refresh=False)
        return status.tools.manim.version or "unknown"

    def _probe_all(self) -> EnvCheckResponse:
        work_dirs = self._work_dirs_provider()
        env = build_subprocess_env()
        search_path = env.get("PATH", "")
        os_name = self._platform_name

        python_res = self._check_python()
        manim_res = self._check_manim(env, os_name)
        ffmpeg_res = self._check_ffmpeg(env, search_path, os_name)
        latex_res = self._check_latex(env, search_path, os_name)
        dvisvgm_res = self._check_dvisvgm(env, search_path, os_name)
        miktex_res = self._check_miktex_auto_install(env, search_path, os_name)

        ready_for_basic = (
            python_res.status == "ok"
            and manim_res.status == "ok"
            and ffmpeg_res.status in ("ok", "warning")
            and ffmpeg_res.path is not None
        )
        ready_for_latex = (
            ready_for_basic
            and latex_res.status == "ok"
            and dvisvgm_res.status == "ok"
            and work_dirs.ascii_ok
        )

        return EnvCheckResponse(
            readyForBasic=ready_for_basic,
            readyForLatex=ready_for_latex,
            workDir=str(work_dirs.root),
            workDirAsciiOk=work_dirs.ascii_ok,
            platform=os_name,
            tools=EnvToolsMap(
                python=python_res,
                manim=manim_res,
                ffmpeg=ffmpeg_res,
                latex=latex_res,
                dvisvgm=dvisvgm_res,
                miktexAutoInstall=miktex_res,
            ),
        )

    def _check_python(self) -> ToolCheckResult:
        version = platform.python_version()
        exe_path = str(Path(sys.executable).resolve())
        major, minor = sys.version_info[:2]
        if (major, minor) >= (3, 10):
            return ToolCheckResult(
                name="Python",
                status="ok",
                version=version,
                path=exe_path,
                detail=f"Python {version} 运行正常",
                fixCommand=None,
            )
        return ToolCheckResult(
            name="Python",
            status="warning",
            version=version,
            path=exe_path,
            detail=f"当前 Python 版本为 {version}，建议使用 Python 3.11 或 3.12 以获得最佳 Manim 兼容性",
            fixCommand="uv python install 3.12",
        )

    def _check_manim(self, env: dict[str, str], os_name: str) -> ToolCheckResult:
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
            detail_hint = _first_non_empty_line(stderr or stdout) or f"退出码 {rc}"
            return ToolCheckResult(
                name="Manim CE",
                status="missing",
                version=None,
                path=None,
                detail=f"未能检测到 Manim CE（{detail_hint}）",
                fixCommand=fix_cmd,
            )

        manim_ver = payload.get("manim")
        manim_file = payload.get("file")
        cairo_ok = bool(payload.get("cairo"))
        pango_ok = bool(payload.get("manimpango"))
        errors = payload.get("errors") or []

        if not manim_ver:
            return ToolCheckResult(
                name="Manim CE",
                status="missing",
                version=None,
                path=None,
                detail="当前 Python 虚拟环境尚未安装 Manim CE",
                fixCommand=fix_cmd,
            )

        if cairo_ok and pango_ok:
            return ToolCheckResult(
                name="Manim CE",
                status="ok",
                version=str(manim_ver),
                path=str(manim_file) if manim_file else None,
                detail=f"Manim Community v{manim_ver} 就绪（Cairo 与 ManimPango 均可用）",
                fixCommand=None,
            )

        missing_libs: list[str] = []
        if not cairo_ok:
            missing_libs.append("cairo")
        if not pango_ok:
            missing_libs.append("manimpango")
        err_suffix = f"（{'; '.join(str(e) for e in errors[:2])}）" if errors else ""
        return ToolCheckResult(
            name="Manim CE",
            status="warning",
            version=str(manim_ver),
            path=str(manim_file) if manim_file else None,
            detail=f"已安装 Manim v{manim_ver}，但图形依赖异常：{', '.join(missing_libs)}{err_suffix}",
            fixCommand=fix_cmd,
        )

    def _check_ffmpeg(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> ToolCheckResult:
        ffmpeg_path = self._which_fn("ffmpeg", search_path)
        ffprobe_path = self._which_fn("ffprobe", search_path)
        fix_cmd = _os_fix_command("ffmpeg", os_name)

        if not ffmpeg_path:
            return ToolCheckResult(
                name="FFmpeg",
                status="missing",
                version=None,
                path=None,
                detail="未检测到 FFmpeg（合成 MP4 视频必需）",
                fixCommand=fix_cmd,
            )

        rc, stdout, stderr = self._run_probe([ffmpeg_path, "-version"], env, 8.0)
        version = _parse_version_token(stdout or stderr)
        if rc != 0:
            return ToolCheckResult(
                name="FFmpeg",
                status="warning",
                version=version,
                path=ffmpeg_path,
                detail=f"发现 FFmpeg 但执行异常：{_first_non_empty_line(stderr or stdout) or f'退出码 {rc}'}",
                fixCommand=fix_cmd,
            )

        if not ffprobe_path:
            return ToolCheckResult(
                name="FFmpeg",
                status="warning",
                version=version,
                path=ffmpeg_path,
                detail=f"FFmpeg {version or ''} 可用，但未检测到配套的 ffprobe",
                fixCommand=fix_cmd,
            )

        return ToolCheckResult(
            name="FFmpeg",
            status="ok",
            version=version,
            path=ffmpeg_path,
            detail=f"FFmpeg {version or ''} 与 ffprobe 均已就绪",
            fixCommand=None,
        )

    def _check_latex(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> ToolCheckResult:
        pdflatex_path = self._which_fn("pdflatex", search_path)
        fix_cmd = _os_fix_command("latex", os_name)

        if not pdflatex_path:
            return ToolCheckResult(
                name="LaTeX (pdflatex)",
                status="missing",
                version=None,
                path=None,
                detail="未检测到 pdflatex；基础模式（文字、坐标曲线、几何积木）仍可正常渲染，MathTex 公式需要安装 LaTeX",
                fixCommand=fix_cmd,
            )

        rc, stdout, stderr = self._run_probe([pdflatex_path, "--version"], env, 8.0)
        first_line = _first_non_empty_line(stdout or stderr)
        version = _parse_version_token(first_line)
        if rc != 0:
            return ToolCheckResult(
                name="LaTeX (pdflatex)",
                status="warning",
                version=version,
                path=pdflatex_path,
                detail=f"检测到 pdflatex 但自检返回异常：{first_line or f'退出码 {rc}'}",
                fixCommand=fix_cmd,
            )

        return ToolCheckResult(
            name="LaTeX (pdflatex)",
            status="ok",
            version=first_line[:80] if first_line else version,
            path=pdflatex_path,
            detail="pdflatex 可用，支持 MathTex / Tex 数学公式排版",
            fixCommand=None,
        )

    def _check_dvisvgm(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> ToolCheckResult:
        dvisvgm_path = self._which_fn("dvisvgm", search_path)
        fix_cmd = _os_fix_command("dvisvgm", os_name)

        if not dvisvgm_path:
            return ToolCheckResult(
                name="dvisvgm",
                status="missing",
                version=None,
                path=None,
                detail="未检测到 dvisvgm（Manim 将 LaTeX 公式转换为矢量路径必需）",
                fixCommand=fix_cmd,
            )

        rc, stdout, stderr = self._run_probe([dvisvgm_path, "--version"], env, 8.0)
        version = _parse_version_token(stdout or stderr)
        if rc != 0:
            return ToolCheckResult(
                name="dvisvgm",
                status="warning",
                version=version,
                path=dvisvgm_path,
                detail=f"检测到 dvisvgm 但执行异常：{_first_non_empty_line(stderr or stdout) or f'退出码 {rc}'}",
                fixCommand=fix_cmd,
            )

        return ToolCheckResult(
            name="dvisvgm",
            status="ok",
            version=version,
            path=dvisvgm_path,
            detail=f"dvisvgm {version or ''} 就绪",
            fixCommand=None,
        )

    def _check_miktex_auto_install(
        self, env: dict[str, str], search_path: str, os_name: str
    ) -> ToolCheckResult:
        if os_name != "Windows":
            return ToolCheckResult(
                name="MiKTeX 自动装包",
                status="na",
                version=None,
                path=None,
                detail="仅适用于 Windows MiKTeX 环境",
                fixCommand=None,
            )

        initexmf_path = self._which_fn("initexmf", search_path)
        if not initexmf_path:
            return ToolCheckResult(
                name="MiKTeX 自动装包",
                status="na",
                version=None,
                path=None,
                detail="未检测到 MiKTeX（若未安装或使用 TeX Live / TinyTeX 可忽略）",
                fixCommand=None,
            )

        rc, stdout, stderr = self._run_probe(
            [initexmf_path, "--show-config-value=[MPM]AutoInstall"],
            env,
            8.0,
        )
        raw_value = _first_non_empty_line(stdout).lower()
        fix_cmd = "initexmf --set-config-value [MPM]AutoInstall=1"

        if rc != 0:
            return ToolCheckResult(
                name="MiKTeX 自动装包",
                status="warning",
                version=None,
                path=initexmf_path,
                detail=f"无法读取 MiKTeX AutoInstall 配置：{_first_non_empty_line(stderr) or f'退出码 {rc}'}",
                fixCommand=fix_cmd,
            )

        if raw_value in ("1", "t", "true", "yes"):
            return ToolCheckResult(
                name="MiKTeX 自动装包",
                status="ok",
                version=raw_value,
                path=initexmf_path,
                detail="已开启静默自动装包（AutoInstall=1），渲染公式时不会弹窗卡死",
                fixCommand=None,
            )

        if raw_value in ("0", "f", "false", "no"):
            return ToolCheckResult(
                name="MiKTeX 自动装包",
                status="warning",
                version=raw_value,
                path=initexmf_path,
                detail="当前关闭了自动装包（AutoInstall=0），不会弹窗卡死，但首次缺少宏包时会报错",
                fixCommand=fix_cmd,
            )

        return ToolCheckResult(
            name="MiKTeX 自动装包",
            status="warning",
            version=raw_value or "ask",
            path=initexmf_path,
            detail="当前为弹窗询问模式，后台渲染缺宏包时可能卡死，建议开启静默自动装包",
            fixCommand=fix_cmd,
        )
