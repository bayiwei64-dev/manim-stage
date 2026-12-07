"""Immutable content-addressed MP4/GIF media hosting and local render cache endpoints."""

from __future__ import annotations

import os
import re
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse

from app.models.render import CacheStatsResponse, ClearCacheResponse

router = APIRouter(prefix="/api/media", tags=["media"])

_VALID_HASH_RE = re.compile(r"^[0-9a-f]{16,64}$")
_UNSAFE_FILENAME_RE = re.compile(r'[\\/:*?"<>|\r\n\x00-\x1f]')
_MEDIA_TYPES: dict[str, str] = {
    "mp4": "video/mp4",
    "gif": "image/gif",
}
_CACHED_SUFFIXES = frozenset({".mp4", ".gif"})


def _sanitize_download_filename(
    raw_name: str | None, fallback_hash: str, ext: str = "mp4"
) -> tuple[str, str]:
    """Return (ascii_fallback_filename, utf8_filename) safe for Content-Disposition."""
    dot_ext = f".{ext}"
    cleaned = _UNSAFE_FILENAME_RE.sub("_", (raw_name or "").strip()).strip(". ")
    if not cleaned:
        cleaned = f"manim-studio-{fallback_hash[:12]}"
    lower_cleaned = cleaned.lower()
    if lower_cleaned.endswith(".mp4") or lower_cleaned.endswith(".gif"):
        stem = cleaned[:-4]
    else:
        stem = cleaned
    utf8_name = f"{stem}{dot_ext}"

    ascii_stem = "".join(ch if (32 <= ord(ch) < 127 and ch not in '"\\;') else "_" for ch in stem)
    ascii_stem = ascii_stem.strip("_ .") or f"manim-studio-{fallback_hash[:12]}"
    ascii_name = f"{ascii_stem}{dot_ext}"
    return ascii_name, utf8_name


def _iter_cached_media_files(cache_dir: Path) -> list[Path]:
    if not cache_dir.is_dir():
        return []
    files: list[Path] = []
    try:
        for item in cache_dir.iterdir():
            if (
                item.is_file()
                and item.suffix.lower() in _CACHED_SUFFIXES
                and not item.name.startswith(".tmp_")
            ):
                files.append(item)
    except OSError:
        return []
    return files


@router.get("/cache/stats", response_model=CacheStatsResponse)
def get_cache_stats(request: Request) -> CacheStatsResponse:
    work_dirs = request.app.state.work_dirs
    cache_dir: Path = work_dirs.cache_dir.resolve()
    count = 0
    total_bytes = 0
    for item in _iter_cached_media_files(cache_dir):
        try:
            total_bytes += item.stat().st_size
            count += 1
        except OSError:
            continue
    return CacheStatsResponse(
        count=count,
        totalBytes=total_bytes,
        workDir=str(work_dirs.root),
    )


@router.delete("/cache", response_model=ClearCacheResponse)
def clear_render_cache(request: Request) -> ClearCacheResponse:
    cache_dir: Path = request.app.state.work_dirs.cache_dir.resolve()
    deleted_count = 0
    freed_bytes = 0
    for item in _iter_cached_media_files(cache_dir):
        try:
            size = item.stat().st_size
            item.unlink()
            deleted_count += 1
            freed_bytes += size
        except OSError:
            continue
    return ClearCacheResponse(deletedCount=deleted_count, freedBytes=freed_bytes)


@router.get("/{content_hash}.{ext}")
def get_rendered_media(
    content_hash: str,
    ext: str,
    request: Request,
    download: int = Query(default=0, description="Set to 1 to force attachment download"),
    filename: str | None = Query(default=None, description="Optional filename when downloading"),
) -> FileResponse:
    normalized_ext = ext.lower()
    media_type = _MEDIA_TYPES.get(normalized_ext)
    if media_type is None:
        raise HTTPException(status_code=400, detail="不支持的媒体格式")

    if not _VALID_HASH_RE.fullmatch(content_hash):
        raise HTTPException(status_code=400, detail="无效的视频哈希标识")

    cache_dir: Path = request.app.state.work_dirs.cache_dir.resolve()
    target = (cache_dir / f"{content_hash}.{normalized_ext}").resolve()

    if target.parent != cache_dir:
        raise HTTPException(status_code=400, detail="非法路径访问")

    if not target.is_file():
        raise HTTPException(status_code=404, detail="视频或动图文件不存在或已过期")

    # Best-effort LRU touch
    try:
        os.utime(target, None)
    except OSError:
        pass

    headers: dict[str, str] = {
        "Cache-Control": "public, max-age=31536000, immutable",
    }
    if download == 1:
        ascii_name, utf8_name = _sanitize_download_filename(filename, content_hash, normalized_ext)
        headers["Content-Disposition"] = (
            f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{quote(utf8_name)}'
        )

    return FileResponse(
        path=target,
        media_type=media_type,
        headers=headers,
    )
