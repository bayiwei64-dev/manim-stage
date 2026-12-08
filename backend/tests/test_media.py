"""Tests for /api/media/{hash}.{ext} path traversal protection, Range 206, all 4 formats, and cache endpoints."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import ensure_work_dirs
from app.main import create_app

_WRITE_HEADERS = {"X-ManimStage-Client": "1"}


def test_media_serves_mp4_with_range_206_and_immutable_cache(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_media")
    valid_hash = "a" * 32
    payload = b"0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    (dirs.cache_dir / f"{valid_hash}.mp4").write_bytes(payload)

    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        res = client.get(f"/api/media/{valid_hash}.mp4")
        assert res.status_code == 200
        assert res.headers["content-type"] == "video/mp4"
        assert "immutable" in res.headers["cache-control"]
        assert res.content == payload

        range_res = client.get(
            f"/api/media/{valid_hash}.mp4",
            headers={"Range": "bytes=0-15"},
        )
        assert range_res.status_code == 206
        assert range_res.content == payload[:16]
        assert range_res.headers["content-range"].startswith("bytes 0-15/")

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
    (tmp_path / "secret.mp4").write_bytes(b"SECRET")

    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        for bad in (
            "short",
            "../secret",
            "..%2F..%2Fsecret",
            "G" * 32,
            "a" * 65,
            "abc_def_1234567890",
        ):
            res = client.get(f"/api/media/{bad}.mp4")
            assert res.status_code in (400, 404), f"Unexpected status {res.status_code} for {bad}"

        assert client.get(f"/api/media/{'f' * 32}.mp4").status_code == 404
        assert client.get(f"/api/media/{'a' * 32}.exe").status_code == 400


def test_media_all_four_formats_and_cache_stats_and_clear(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_all_formats")
    files_spec = [
        ("a" * 32, "mp4", "video/mp4", b"\x00\x00\x00\x18ftypmp42" + b"X" * 100),
        ("b" * 32, "gif", "image/gif", b"GIF89a" + b"\x00" * 64),
        ("c" * 32, "webm", "video/webm", b"\x1a\x45\xdf\xa3" + b"W" * 80),
        ("d" * 32, "png", "image/png", b"\x89PNG\r\n\x1a\n" + b"P" * 50),
    ]
    total_expected = 0
    for h, ext, _, data in files_spec:
        (dirs.cache_dir / f"{h}.{ext}").write_bytes(data)
        total_expected += len(data)

    (dirs.cache_dir / ".tmp_inflight.webm").write_bytes(b"TEMP")

    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        for h, ext, mime, data in files_spec:
            res = client.get(f"/api/media/{h}.{ext}")
            assert res.status_code == 200
            assert res.headers["content-type"] == mime
            assert res.content == data

            # Verify 5-char .webm and 4-char .png/.gif/.mp4 suffix handling (no hardcoded [:-4] bug!)
            dl = client.get(
                f"/api/media/{h}.{ext}",
                params={"download": 1, "filename": f"clip_demo.{ext}"},
            )
            assert dl.status_code == 200
            cd = dl.headers.get("content-disposition", "")
            assert f'filename="clip_demo.{ext}"' in cd

        stats = client.get("/api/media/cache/stats")
        assert stats.status_code == 200
        assert stats.json() == {
            "count": 4,
            "totalBytes": total_expected,
            "workDir": str(dirs.root),
        }

        cleared = client.delete("/api/media/cache", headers=_WRITE_HEADERS)
        assert cleared.status_code == 200
        assert cleared.json() == {
            "deletedCount": 4,
            "freedBytes": total_expected,
        }

        after = client.get("/api/media/cache/stats").json()
        assert after["count"] == 0
        assert after["totalBytes"] == 0
        assert (dirs.cache_dir / ".tmp_inflight.webm").is_file()


def test_clear_cache_also_purges_partial_movie_scratch_files(tmp_path: Path) -> None:
    dirs = ensure_work_dirs(tmp_path / "work_scratch_purge")
    cached_payload = b"\x00\x00\x00\x18ftypmp42" + b"A" * 120
    scratch_payload = b"PARTIAL_MOVIE_CHUNK" * 20

    cached_file = dirs.cache_dir / f"{'e' * 32}.mp4"
    cached_file.write_bytes(cached_payload)

    partial_file = (
        dirs.media_dir / "videos" / "scene" / "480p15" / "partial_movie_files" / "Demo" / "123.mp4"
    )
    partial_file.parent.mkdir(parents=True, exist_ok=True)
    partial_file.write_bytes(scratch_payload)

    tex_keep = dirs.media_dir / "Tex" / "formula.svg"
    tex_keep.parent.mkdir(parents=True, exist_ok=True)
    tex_keep.write_text("<svg/>", encoding="utf-8")

    expected_total = len(cached_payload) + len(scratch_payload)
    app = create_app(work_dirs=dirs)
    with TestClient(app) as client:
        stats = client.get("/api/media/cache/stats").json()
        assert stats["count"] == 1
        assert stats["totalBytes"] == expected_total

        cleared = client.delete("/api/media/cache", headers=_WRITE_HEADERS).json()
        assert cleared["deletedCount"] == 1
        assert cleared["freedBytes"] == expected_total

        assert not cached_file.exists()
        assert not partial_file.exists()
        assert (dirs.media_dir / "videos").is_dir()
        assert tex_keep.is_file()

        after = client.get("/api/media/cache/stats").json()
        assert after["count"] == 0
        assert after["totalBytes"] == 0
