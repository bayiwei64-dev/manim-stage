"""Tests for /api/media/{hash}.mp4 path traversal protection, Range 206, and downloads."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import ensure_work_dirs
from app.main import create_app


def test_media_serves_mp4_with_range_206_and_immutable_cache(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_media")
    valid_hash = "a" * 32
    payload = b"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    (dirs.cache_dir / f"{valid_hash}.mp4").write_bytes(payload)

    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        # Full fetch
        res = client.get(f"/api/media/{valid_hash}.mp4")
        assert res.status_code == 200
        assert res.headers["content-type"] == "video/mp4"
        assert "immutable" in res.headers["cache-control"]
        assert res.content == payload

        # HTTP Range partial fetch (206)
        range_res = client.get(
            f"/api/media/{valid_hash}.mp4",
            headers={"Range": "bytes=0-15"},
        )
        assert range_res.status_code == 206
        assert range_res.content == payload[:16]
        assert range_res.headers["content-range"].startswith("bytes 0-15/")

        # Download attachment with Chinese filename
        dl_res = client.get(
            f"/api/media/{valid_hash}.mp4",
            params={"download": 1, "filename": "正弦函数导数"},
        )
        assert dl_res.status_code == 200
        cd = dl_res.headers.get("content-disposition", "")
        assert cd.startswith("attachment;")
        assert "filename*=UTF-8''" in cd


def test_media_rejects_path_traversal_and_invalid_hashes(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_sec")
    secret_file = tmp_path / "secret.mp4"
    secret_file.write_bytes(b"SECRET")

    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        for bad in (
            "short",
            "../secret",
            "..%2F..%2Fsecret",
            "G" * 32,  # uppercase / non-hex
            "a" * 65,  # too long
            "abc_def_1234567890",
        ):
            res = client.get(f"/api/media/{bad}.mp4")
            assert res.status_code in (400, 404), f"Unexpected status {res.status_code} for {bad}"

        # Missing valid hash -> 404
        missing = client.get(f"/api/media/{'f' * 32}.mp4")
        assert missing.status_code == 404

        # Disallowed file extension -> 400
        bad_ext = client.get(f"/api/media/{'a' * 32}.exe")
        assert bad_ext.status_code == 400


def test_media_gif_and_cache_stats_and_clear(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_gif_cache")
    mp4_hash = "b" * 32
    gif_hash = "c" * 32
    mp4_bytes = b"\x00\x00\x00\x18ftypmp42" + b"X" * 100
    gif_bytes = b"GIF89a" + b"\x00" * 64
    (dirs.cache_dir / f"{mp4_hash}.mp4").write_bytes(mp4_bytes)
    (dirs.cache_dir / f"{gif_hash}.gif").write_bytes(gif_bytes)
    # Temp file must be ignored by stats and clear
    (dirs.cache_dir / ".tmp_inflight.mp4").write_bytes(b"TEMP")

    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        gif_res = client.get(f"/api/media/{gif_hash}.gif")
        assert gif_res.status_code == 200
        assert gif_res.headers["content-type"] == "image/gif"
        assert gif_res.content == gif_bytes

        gif_dl = client.get(
            f"/api/media/{gif_hash}.gif",
            params={"download": 1, "filename": "欧拉公式动图"},
        )
        assert gif_dl.status_code == 200
        cd = gif_dl.headers.get("content-disposition", "")
        assert cd.startswith("attachment;")
        assert ".gif" in cd

        stats = client.get("/api/media/cache/stats")
        assert stats.status_code == 200
        stats_json = stats.json()
        assert stats_json["count"] == 2
        assert stats_json["totalBytes"] == len(mp4_bytes) + len(gif_bytes)
        assert stats_json["workDir"] == str(dirs.root)

        cleared = client.delete("/api/media/cache")
        assert cleared.status_code == 200
        assert cleared.json() == {
            "deletedCount": 2,
            "freedBytes": len(mp4_bytes) + len(gif_bytes),
        }

        after = client.get("/api/media/cache/stats").json()
        assert after["count"] == 0
        assert after["totalBytes"] == 0
        assert (dirs.cache_dir / ".tmp_inflight.mp4").is_file()
