"""End-to-end FastAPI router tests (health, docs redirect, CORS, env, preflight 422, render, SSE)."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import ensure_work_dirs
from app.main import create_app
from app.services.render_manager import RenderManager
from tests.test_render_manager import _StubEnvDoctor, _make_fake_manim_popen

_WRITE_HEADERS = {"X-ManimStage-Client": "1"}


def test_health_docs_and_cors(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_api")
    doctor = _StubEnvDoctor(dirs)
    app = create_app(work_dirs=dirs, env_doctor=doctor)

    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        assert res.json() == {
            "status": "ok",
            "ok": True,
            "version": "2.2.0",
            "name": "ManimStage",
        }

        docs_redirect = client.get("/docs", follow_redirects=False)
        assert docs_redirect.status_code in (302, 307)
        assert docs_redirect.headers.get("location") == "/api/docs"
        docs_page = client.get("/docs", follow_redirects=True)
        assert docs_page.status_code == 200
        assert "Swagger UI" in docs_page.text

        # Allowed localhost and Tauri v2 desktop origins
        for origin in (
            "http://localhost:5173",
            "http://127.0.0.1:8765",
            "http://tauri.localhost",
            "https://tauri.localhost",
            "tauri://localhost",
        ):
            cors_ok = client.options(
                "/api/render",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "X-ManimStage-Client, X-ManimStage-Lang, Content-Type",
                },
            )
            assert cors_ok.headers.get("access-control-allow-origin") == origin

        # Disallowed external origin
        cors_bad = client.options(
            "/api/health",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert cors_bad.headers.get("access-control-allow-origin") is None


def test_env_and_render_api_flow(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_flow")
    doctor = _StubEnvDoctor(dirs)
    popen_fn, _ = _make_fake_manim_popen(sleep_seconds=0.05)
    manager = RenderManager(work_dirs=dirs, env_doctor=doctor, popen_factory=popen_fn)
    app = create_app(work_dirs=dirs, env_doctor=doctor, render_manager=manager)

    with TestClient(app) as client:
        env_res = client.get("/api/env")
        assert env_res.status_code == 200
        assert env_res.json()["readyForBasic"] is True

        recheck_res = client.post("/api/env/recheck", headers=_WRITE_HEADERS)
        assert recheck_res.status_code == 200
        assert recheck_res.json()["tools"]["manim"]["status"] == "ok"

        # Preflight failure returns structured 422
        bad_syntax = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": "class Demo(Scene):\n    def construct(self):\n        x = (\n",
                "sceneClassName": "Demo",
                "quality": "draft",
            },
        )
        assert bad_syntax.status_code == 422
        body = bad_syntax.json()
        assert body["error"]["category"] == "syntax"
        assert body["error"]["lineNumber"] is not None

        # Valid render -> SSE -> media 200
        valid_code = (
            "from manim import *\n"
            "class ApiDemo(Scene):\n"
            "    def construct(self):\n"
            "        self.play(Create(Circle()))\n"
        )
        submit = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": valid_code,
                "sceneClassName": "ApiDemo",
                "quality": "draft",
            },
        )
        assert submit.status_code == 200
        job_id = submit.json()["jobId"]
        content_hash = submit.json()["contentHash"]

        sse_text = ""
        with client.stream("GET", f"/api/render/{job_id}/events") as stream:
            assert stream.status_code == 200
            assert "text/event-stream" in stream.headers["content-type"]
            for chunk in stream.iter_text():
                sse_text += chunk

        assert "event: done" in sse_text
        assert f"/api/media/{content_hash}.mp4" in sse_text

        snap = client.get(f"/api/render/{job_id}")
        assert snap.status_code == 200
        assert snap.json()["status"] == "done"

        video = client.get(f"/api/media/{content_hash}.mp4")
        assert video.status_code == 200
        assert video.headers["content-type"] == "video/mp4"

        assert client.get("/api/render/doesnotexist").status_code == 404
        assert client.delete("/api/render/doesnotexist", headers=_WRITE_HEADERS).status_code == 404
