"""Immutable content-addressed MP4 media hosting with HTTP Range and download support."""

from __future__ import annotations

import os
import re
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api/media", tags=["media"])

_VALID_HASH_RE = re.compile(r"^[0-9a-f]{16,64}$")
_UNSAFE_FILENAME_RE = re.compile(r'[\\/:*?"<>|\r\n\x00-\x1f]')


def _sanitize_download_filename(raw_name: str | None, fallback_hash: str) -> tuple[str, str]:
    """Return (ascii_fallback_filename, utf8_filename) safe for Content-Disposition."""
    cleaned = _UNSAFE_FILENAME_RE.sub("_", (raw_name or "").strip()).strip(". ")
    if not cleaned:
        cleaned = f"manim-studio-{fallback_hash[:12]}"
    if not cleaned.lower().endswith(".mp4"):
        cleaned = f"{cleaned}.mp4"

    stem = cleaned[:-4]
    ascii_stem = "".join(ch if (32 <= ord(ch) < 127 and ch not in '"\\;') else "_" for ch in stem)
    ascii_stem = ascii_stem.strip("_ .")
    if not ascii_stem:
        ascii_stem = f"manim-studio-{fallback_hash[:12]}"
    return f"{ascii_stem}.mp4", cleaned


@router.get("/{content_hash}.mp4")
def get_rendered_video(
    content_hash: str,
    request: Request,
    download: int = Query(default=0, description="Set to 1 to force attachment download"),
    filename: str | None = Query(default=None, description="Optional filename when downloading"),
) -> FileResponse:
    if not _VALID_HASH_RE.fullmatch(content_hash):
        raise HTTPException(status_code=400, detail="无效的视频哈希标识")

    cache_dir: Path = request.app.state.work_dirs.cache_dir.resolve()
    target = (cache_dir / f"{content_hash}.mp4").resolve()

    if target.parent != cache_dir:
        raise HTTPException(status_code=400, detail="非法路径访问")

    if not target.is_file():
        raise HTTPException(status_code=404, detail="视频文件不存在或已过期")

    # Best-effort LRU touch
    try:
        os.utime(target, None)
    except OSError:
        pass

    headers: dict[str, str] = {
        "Cache-Control": "public, max-age=31536000, immutable",
    }
    if download == 1:
        ascii_name, utf8_name = _sanitize_download_filename(filename, content_hash)
        headers["Content-Disposition"] = (
            f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{quote(utf8_name)}'
        )

    return FileResponse(
        path=target,
        media_type="video/mp4",
        headers=headers,
    )
