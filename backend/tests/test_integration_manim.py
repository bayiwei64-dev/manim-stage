"""Live integration tests exercising real Manim CE (+ LaTeX, 9:16, GIF, PNG -s, WebM -t alpha)."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import build_subprocess_env, ensure_work_dirs
from app.main import create_app

_WRITE_HEADERS = {"X-ManimStage-Client": "1"}
_WRITE_ZH_HEADERS = {"X-ManimStage-Client": "1", "X-ManimStage-Lang": "zh"}


def test_real_manim_render_cache_range_and_runtime_error(tmp_path: Path) -> None:
    """Render a real Manim scene (Chinese Text + Axes + curve) end-to-end via FastAPI."""
    work_dirs = ensure_work_dirs(tmp_path / "live_ascii_work")
    app = create_app(work_dirs=work_dirs)

    with TestClient(app) as client:
        env = client.get("/api/env?refresh=true").json()
        if not env["readyForBasic"]:
            pytest.skip(
                "Local Manim/FFmpeg environment is not ready for live render integration test"
            )

        assert env["workDirAsciiOk"] is True

        scene_code = (
            "from manim import *\n"
            "import numpy as np\n\n"
            "class LiveIntegrationScene(Scene):\n"
            "    def construct(self):\n"
            '        self.camera.background_color = "#0F172A"\n'
            '        title = Text("二次函数预览", font_size=36, color="#F8FAFC")\n'
            "        title.to_edge(UP, buff=0.5)\n"
            "        axes = Axes(\n"
            "            x_range=[-3, 3, 1],\n"
            "            y_range=[-1, 5, 1],\n"
            "            x_length=5.5,\n"
            "            y_length=3.2,\n"
            "            tips=True,\n"
            '            axis_config={"include_numbers": False},\n'
            "        )\n"
            '        curve = axes.plot(lambda x: 0.5 * x**2, x_range=[-3, 3], color="#38BDF8")\n'
            "        self.play(FadeIn(title), Create(axes), run_time=0.4)\n"
            "        self.play(Create(curve), run_time=0.4)\n"
            "        self.wait(0.2)\n"
        )

        submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": scene_code,
                "sceneClassName": "LiveIntegrationScene",
                "quality": "draft",
                "requiresLatex": False,
            },
        )
        assert submit.status_code == 200
        job = submit.json()
        assert job["status"] == "queued"
        job_id = job["jobId"]
        content_hash = job["contentHash"]

        sse_body = ""
        with client.stream("GET", f"/api/render/{job_id}/events") as stream:
            assert stream.status_code == 200
            for chunk in stream.iter_text():
                sse_body += chunk

        assert "event: done" in sse_body
        assert f"/api/media/{content_hash}.mp4" in sse_body

        media_res = client.get(f"/api/media/{content_hash}.mp4")
        assert media_res.status_code == 200
        assert media_res.headers["content-type"] == "video/mp4"
        assert len(media_res.content) > 1000
        assert b"ftyp" in media_res.content[:64]
        moov_pos = media_res.content.find(b"moov")
        mdat_pos = media_res.content.find(b"mdat")
        assert moov_pos != -1 and mdat_pos != -1 and moov_pos < mdat_pos

        range_res = client.get(
            f"/api/media/{content_hash}.mp4",
            headers={"Range": "bytes=0-511"},
        )
        assert range_res.status_code == 206
        assert len(range_res.content) == 512

        cached = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": scene_code,
                "sceneClassName": "LiveIntegrationScene",
                "quality": "draft",
                "requiresLatex": False,
            },
        )
        assert cached.status_code == 200
        assert cached.json()["status"] == "cached"
        assert cached.json()["cacheHit"] is True
        assert cached.json()["contentHash"] == content_hash

        broken_code = (
            "from manim import *\n\n"
            "class BrokenScene(Scene):\n"
            "    def construct(self):\n"
            "        self.play(Create(non_existent_mobject))\n"
        )
        bad_submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": broken_code,
                "sceneClassName": "BrokenScene",
                "quality": "draft",
                "requiresLatex": False,
            },
        )
        assert bad_submit.status_code == 200
        bad_job_id = bad_submit.json()["jobId"]
        bad_sse = ""
        with client.stream("GET", f"/api/render/{bad_job_id}/events") as stream:
            for chunk in stream.iter_text():
                bad_sse += chunk
        assert "event: error" in bad_sse
        snap = client.get(f"/api/render/{bad_job_id}").json()
        assert snap["status"] == "error"
        assert snap["error"]["category"] == "runtime"
        assert snap["error"]["lineNumber"] == 5


def test_real_manim_mathtex_and_latex_error_parsing(tmp_path: Path) -> None:
    """Render a real MathTex + TransformMatchingTex scene and verify live LaTeX error parsing."""
    work_dirs = ensure_work_dirs(tmp_path / "live_latex_work")
    app = create_app(work_dirs=work_dirs)

    with TestClient(app) as client:
        env = client.get("/api/env?refresh=true").json()
        if not env["readyForLatex"]:
            pytest.skip("Local LaTeX/dvisvgm environment is not ready for live MathTex test")

        assert env["readyForBasic"] is True
        assert env["readyForLatex"] is True
        assert env["tools"]["latex"]["status"] == "ok"
        assert env["tools"]["dvisvgm"]["status"] == "ok"
        assert env["tools"]["miktexAutoInstall"]["status"] in ("ok", "na")

        tex_code = (
            "from manim import *\n\n"
            "class LiveLatexScene(Scene):\n"
            "    def construct(self):\n"
            '        self.camera.background_color = "#0F172A"\n'
            '        eq1 = MathTex(r"a^2 + b^2", font_size=56, substrings_to_isolate=[r"a^2", r"b^2"])\n'
            '        eq2 = MathTex(r"a^2 + b^2 = c^2", font_size=56, substrings_to_isolate=[r"a^2", r"b^2"])\n'
            "        self.play(Write(eq1), run_time=0.4)\n"
            "        self.play(TransformMatchingTex(eq1, eq2), run_time=0.4)\n"
            "        self.wait(0.2)\n"
        )

        submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": tex_code,
                "sceneClassName": "LiveLatexScene",
                "quality": "draft",
                "requiresLatex": True,
            },
        )
        assert submit.status_code == 200
        job_id = submit.json()["jobId"]
        content_hash = submit.json()["contentHash"]

        sse_body = ""
        with client.stream("GET", f"/api/render/{job_id}/events") as stream:
            assert stream.status_code == 200
            for chunk in stream.iter_text():
                sse_body += chunk

        assert "event: done" in sse_body
        mp4 = client.get(f"/api/media/{content_hash}.mp4")
        assert mp4.status_code == 200
        assert len(mp4.content) > 1000
        assert b"ftyp" in mp4.content[:64]

        # 1) Unclosed LaTeX environment in Chinese mode
        unclosed_tex_code = (
            "from manim import *\n\n"
            "class UnclosedLatexScene(Scene):\n"
            "    def construct(self):\n"
            '        eq = MathTex(r"\\begin{pmatrix} 1 & 2")\n'
            "        self.play(Write(eq))\n"
        )
        unclosed_submit = client.post(
            "/api/render",
            headers=_WRITE_ZH_HEADERS,
            json={
                "code": unclosed_tex_code,
                "sceneClassName": "UnclosedLatexScene",
                "quality": "draft",
                "requiresLatex": True,
            },
        )
        assert unclosed_submit.status_code == 200
        unclosed_job_id = unclosed_submit.json()["jobId"]
        unclosed_sse = ""
        with client.stream("GET", f"/api/render/{unclosed_job_id}/events") as stream:
            for chunk in stream.iter_text():
                unclosed_sse += chunk
        assert "event: error" in unclosed_sse
        unclosed_snap = client.get(f"/api/render/{unclosed_job_id}").json()
        assert unclosed_snap["status"] == "error"
        assert unclosed_snap["error"]["category"] == "latex"
        assert unclosed_snap["error"]["lineNumber"] == 5

        # 2) Undefined control sequence in zh mode
        bad_tex_code = (
            "from manim import *\n\n"
            "class BrokenLatexScene(Scene):\n"
            "    def construct(self):\n"
            '        eq = MathTex(r"\\undefinedcmdxyz{1}")\n'
            "        self.play(Write(eq))\n"
        )
        bad_submit = client.post(
            "/api/render",
            headers=_WRITE_ZH_HEADERS,
            json={
                "code": bad_tex_code,
                "sceneClassName": "BrokenLatexScene",
                "quality": "draft",
                "requiresLatex": True,
            },
        )
        assert bad_submit.status_code == 200
        bad_job_id = bad_submit.json()["jobId"]

        bad_sse = ""
        with client.stream("GET", f"/api/render/{bad_job_id}/events") as stream:
            for chunk in stream.iter_text():
                bad_sse += chunk

        assert "event: error" in bad_sse
        snap = client.get(f"/api/render/{bad_job_id}").json()
        assert snap["status"] == "error"
        assert snap["error"]["category"] == "latex"
        assert snap["error"]["lineNumber"] == 5
        assert "Undefined control sequence" in snap["error"]["detail"]
        assert "未定义命令" in snap["error"]["title"]


def test_real_manim_vertical_9_16_gif_png_and_transparent_webm(tmp_path: Path) -> None:
    """Live Manim CE tests for 9:16 MP4, 1:1 GIF, -s PNG, -t transparent WebM alpha, and 422 MP4+alpha."""
    work_dirs = ensure_work_dirs(tmp_path / "live_formats_work")
    app = create_app(work_dirs=work_dirs)

    with TestClient(app) as client:
        env = client.get("/api/env?refresh=true").json()
        if not env["readyForBasic"]:
            pytest.skip("Local Manim/FFmpeg environment is not ready")

        code = (
            "from manim import *\n\n"
            "class FormatsDemoScene(Scene):\n"
            "    def construct(self):\n"
            '        self.camera.background_color = "#0F172A"\n'
            '        c = Circle(radius=1.0, color="#38BDF8", fill_opacity=0.6)\n'
            '        d = Dot(color="#FACC15")\n'
            "        self.play(GrowFromCenter(c), FadeIn(d), run_time=0.3)\n"
            "        self.wait(0.2)\n"
        )

        # 0) transparent=True + outputFormat="mp4" MUST be rejected with HTTP 422
        mp4_alpha = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": code,
                "sceneClassName": "FormatsDemoScene",
                "quality": "draft",
                "outputFormat": "mp4",
                "transparent": True,
            },
        )
        assert mp4_alpha.status_code == 422
        assert mp4_alpha.json()["error"]["category"] == "syntax"

        # 1) 9:16 vertical MP4 render (in zh mode to verify localized progress)
        v_submit = client.post(
            "/api/render",
            headers=_WRITE_ZH_HEADERS,
            json={
                "code": code,
                "sceneClassName": "FormatsDemoScene",
                "quality": "draft",
                "aspectRatio": "9:16",
                "outputFormat": "mp4",
            },
        )
        assert v_submit.status_code == 200
        v_job = v_submit.json()
        v_sse = ""
        with client.stream("GET", f"/api/render/{v_job['jobId']}/events") as stream:
            for chunk in stream.iter_text():
                v_sse += chunk
        assert "event: done" in v_sse
        assert "正在渲染第 1/2 段动画..." in v_sse

        v_mp4 = client.get(f"/api/media/{v_job['contentHash']}.mp4")
        assert v_mp4.status_code == 200
        assert b"ftyp" in v_mp4.content[:64]

        sub_env = build_subprocess_env()
        ffprobe = shutil.which("ffprobe", path=sub_env["PATH"])
        if ffprobe:
            cached_mp4 = work_dirs.cache_dir / f"{v_job['contentHash']}.mp4"
            probe = subprocess.run(
                [
                    ffprobe,
                    "-v",
                    "error",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "stream=width,height",
                    "-of",
                    "csv=p=0:s=x",
                    str(cached_mp4),
                ],
                capture_output=True,
                text=True,
                env=sub_env,
                timeout=10,
            )
            assert probe.returncode == 0
            assert probe.stdout.strip() == "360x640"

        # 2) Still-frame PNG (-s) render -> images/ discovery + PNG magic bytes
        png_submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": code,
                "sceneClassName": "FormatsDemoScene",
                "quality": "draft",
                "outputFormat": "png",
                "transparent": True,
            },
        )
        assert png_submit.status_code == 200
        png_job = png_submit.json()
        png_sse = ""
        with client.stream("GET", f"/api/render/{png_job['jobId']}/events") as stream:
            for chunk in stream.iter_text():
                png_sse += chunk
        assert "event: done" in png_sse
        png_res = client.get(f"/api/media/{png_job['contentHash']}.png")
        assert png_res.status_code == 200
        assert png_res.headers["content-type"] == "image/png"
        assert png_res.content[:8] == b"\x89PNG\r\n\x1a\n"

        # 3) Transparent WebM (VP9 alpha) render -> verify alpha_mode == "1" via ffprobe
        webm_submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": code,
                "sceneClassName": "FormatsDemoScene",
                "quality": "draft",
                "outputFormat": "webm",
                "transparent": True,
            },
        )
        assert webm_submit.status_code == 200
        webm_job = webm_submit.json()
        webm_sse = ""
        with client.stream("GET", f"/api/render/{webm_job['jobId']}/events") as stream:
            for chunk in stream.iter_text():
                webm_sse += chunk
        assert "event: done" in webm_sse
        webm_res = client.get(f"/api/media/{webm_job['contentHash']}.webm")
        assert webm_res.status_code == 200
        assert webm_res.headers["content-type"] == "video/webm"
        assert webm_res.content[:4] == b"\x1a\x45\xdf\xa3"

        if ffprobe:
            cached_webm = work_dirs.cache_dir / f"{webm_job['contentHash']}.webm"
            wp = subprocess.run(
                [ffprobe, "-v", "error", "-show_streams", "-of", "json", str(cached_webm)],
                capture_output=True,
                text=True,
                env=sub_env,
                timeout=10,
            )
            assert wp.returncode == 0
            streams = json.loads(wp.stdout)["streams"]
            assert streams[0].get("tags", {}).get("alpha_mode") == "1"

        # 4) 1:1 GIF export
        gif_submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": code,
                "sceneClassName": "FormatsDemoScene",
                "quality": "draft",
                "aspectRatio": "1:1",
                "outputFormat": "gif",
            },
        )
        assert gif_submit.status_code == 200
        gif_job = gif_submit.json()
        gif_sse = ""
        with client.stream("GET", f"/api/render/{gif_job['jobId']}/events") as stream:
            for chunk in stream.iter_text():
                gif_sse += chunk
        assert "event: done" in gif_sse
        gif_res = client.get(f"/api/media/{gif_job['contentHash']}.gif")
        assert gif_res.status_code == 200
        assert gif_res.headers["content-type"] == "image/gif"
        assert gif_res.content[:6] in (b"GIF89a", b"GIF87a")

        # 5) Cache stats & clear cover all 4 formats
        stats = client.get("/api/media/cache/stats").json()
        assert stats["count"] == 4
        cleared = client.delete("/api/media/cache", headers=_WRITE_HEADERS).json()
        assert cleared["deletedCount"] == 4
        assert cleared["freedBytes"] == stats["totalBytes"]
