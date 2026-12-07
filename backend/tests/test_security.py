"""Tests for P0 local security hardening, single-port SPA serving, and bilingual responses."""

from __future__ import annotations

import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import ensure_work_dirs
from app.main import create_app
from tests.test_render_manager import _StubEnvDoctor

_CJK_RE = re.compile(r"[\u4e00-\u9fff]")
_WRITE_HEADERS = {"X-ManimStage-Client": "1"}


def test_host_allowlist_blocks_dns_rebinding(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_host")
    app = create_app(work_dirs=dirs, env_doctor=_StubEnvDoctor(dirs))

    with TestClient(app) as client:
        for ok_host in ("127.0.0.1:8765", "localhost:8765", "localhost:5173", "[::1]:8765", "testserver"):
            res = client.get("/api/health", headers={"Host": ok_host})
            assert res.status_code == 200, f"Expected 200 for Host={ok_host}, got {res.status_code}"

        for bad_host in ("evil.example.com", "evil.example.com:8765", "127.0.0.1.evil.com:8765"):
            res = client.get("/api/health", headers={"Host": bad_host})
            assert res.status_code in (400, 403), f"Expected block for Host={bad_host}"
            assert "detail" in res.json()


def test_write_api_guard_and_get_exemption(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_guard")
    media_hash = "a" * 32
    (dirs.cache_dir / f"{media_hash}.mp4").write_bytes(b"\x00\x00\x00\x18ftypmp42DEMO")
    app = create_app(work_dirs=dirs, env_doctor=_StubEnvDoctor(dirs))

    with TestClient(app) as client:
        # GET endpoints MUST work without X-ManimStage-Client (EventSource / <video> / <img>)
        assert client.get("/api/health").status_code == 200
        assert client.get("/api/env").status_code == 200
        assert client.get("/api/media/cache/stats").status_code == 200
        assert client.get(f"/api/media/{media_hash}.mp4").status_code == 200

        # POST / DELETE without X-ManimStage-Client -> 403
        assert client.post("/api/env/recheck").status_code == 403
        assert client.delete("/api/media/cache").status_code == 403
        assert client.delete("/api/render/nonexistent").status_code == 403
        no_hdr_render = client.post(
            "/api/render",
            json={"code": "class A(Scene): pass", "sceneClassName": "A"},
        )
        assert no_hdr_render.status_code == 403

        # Foreign Origin on POST / DELETE -> 403 even with X-ManimStage-Client: 1
        foreign_render = client.post(
            "/api/render",
            headers={**_WRITE_HEADERS, "Origin": "https://evil.example"},
            json={"code": "class A(Scene): pass", "sceneClassName": "A"},
        )
        assert foreign_render.status_code == 403

        foreign_clear = client.delete(
            "/api/media/cache",
            headers={**_WRITE_HEADERS, "Origin": "https://evil.example"},
        )
        assert foreign_clear.status_code == 403

        # Allowed localhost Origin succeeds
        ok_recheck = client.post(
            "/api/env/recheck",
            headers={**_WRITE_HEADERS, "Origin": "http://127.0.0.1:8765"},
        )
        assert ok_recheck.status_code == 200

        # POST /api/render with non-JSON Content-Type -> 415
        bad_ct = client.post(
            "/api/render",
            headers={**_WRITE_HEADERS, "Content-Type": "text/plain"},
            content='{"code":"class A(Scene): pass","sceneClassName":"A"}',
        )
        assert bad_ct.status_code == 415
        assert "application/json" in bad_ct.json()["detail"]


def test_single_port_spa_serving_and_api_404_json(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_spa")
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><html><body>ManimStage SPA</body></html>", encoding="utf-8")
    (dist / "assets" / "bundle.js").write_text("console.log('manim-stage');", encoding="utf-8")

    app = create_app(work_dirs=dirs, env_doctor=_StubEnvDoctor(dirs), static_dir=dist)
    with TestClient(app) as client:
        root_res = client.get("/")
        assert root_res.status_code == 200
        assert "ManimStage SPA" in root_res.text
        assert root_res.headers.get("cache-control") == "no-cache"

        asset_res = client.get("/assets/bundle.js")
        assert asset_res.status_code == 200
        assert "manim-stage" in asset_res.text

        # Unknown /api/* route MUST return 404 JSON, never index.html!
        missing_api = client.get("/api/nonexistent-endpoint")
        assert missing_api.status_code == 404
        assert "application/json" in missing_api.headers["content-type"]
        assert "detail" in missing_api.json()


def test_bilingual_default_en_has_zero_chinese_and_zh_returns_chinese(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_i18n")
    app = create_app(work_dirs=dirs, env_doctor=_StubEnvDoctor(dirs))

    with TestClient(app) as client:
        # Default (en): preflight 422 must have zero CJK characters
        en_err = client.post(
            "/api/render",
            headers=_WRITE_HEADERS,
            json={
                "code": "class A(Scene):\n    pass\n",
                "sceneClassName": "A",
                "outputFormat": "mp4",
                "transparent": True,
            },
        )
        assert en_err.status_code == 422
        en_body = en_err.text
        assert not _CJK_RE.search(en_body), f"Unexpected CJK in English default response: {en_body}"
        assert "MP4" in en_err.json()["error"]["title"]

        # Chinese (zh): returns localized Chinese message
        zh_err = client.post(
            "/api/render",
            headers={**_WRITE_HEADERS, "X-ManimStage-Lang": "zh"},
            json={
                "code": "class A(Scene):\n    pass\n",
                "sceneClassName": "A",
                "outputFormat": "mp4",
                "transparent": True,
            },
        )
        assert zh_err.status_code == 422
        assert _CJK_RE.search(zh_err.json()["error"]["title"])
