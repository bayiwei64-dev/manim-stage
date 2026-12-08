"""Immutable content-addressed MP4/GIF/WebM/PNG media hosting and local cache endpoints."""

from __future__ import annotations

import os
import re
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse

from app.i18n import resolve_lang, tr
from app.models.render import CacheStatsResponse, ClearCacheResponse
from app.services.render_cache import CACHED_MEDIA_SUFFIXES
from app.services.render_process import purge_partial_video_cache

router = APIRouter(prefix="/api/media", tags=["media"])

_VALID_MEDIA_FILENAME_RE = re.compile(r"^([0-9a-f]{16,64})\.(mp4|gif|webm|png)$")
_UNSAFE_FILENAME_RE = re.compile(r'[\\/:*?"<>|\r\n\x00-\x1f]')
_MEDIA_TYPES: dict[str, str] = {
    "mp4": "video/mp4",
    "gif": "image/gif",
    "webm": "video/webm",
    "png": "image/png",
}


def _sanitize_download_filename(
    raw_name: str | None, fallback_hash: str, ext: str = "mp4"
) -> tuple[str, str]:
    """Return (ascii_fallback_filename, utf8_filename) safe for Content-Disposition."""
    dot_ext = f".{ext}"
    cleaned = _UNSAFE_FILENAME_RE.sub("_", (raw_name or "").strip()).strip(". ")
    if not cleaned:
        cleaned = f"manim-stage-{fallback_hash[:12]}"

    cleaned_path = Path(cleaned)
    if cleaned_path.suffix.lower() in CACHED_MEDIA_SUFFIXES:
        stem = cleaned_path.stem
    else:
        stem = cleaned

    stem = stem.strip(". ") or f"manim-stage-{fallback_hash[:12]}"
    utf8_name = f"{stem}{dot_ext}"

    ascii_stem = "".join(ch if (32 <= ord(ch) < 127 and ch not in '"\\;') else "_" for ch in stem)
    ascii_stem = ascii_stem.strip("_ .") or f"manim-stage-{fallback_hash[:12]}"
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
                and item.suffix.lower() in CACHED_MEDIA_SUFFIXES
                and not item.name.startswith(".tmp_")
            ):
                files.append(item)
    except OSError:
        return []
    return files


def _measure_scratch_video_bytes(media_dir: Path) -> int:
    videos_dir = media_dir / "videos"
    if not videos_dir.is_dir():
        return 0
    total = 0
    try:
        for item in videos_dir.rglob("*"):
            if item.is_file():
                try:
                    total += item.stat().st_size
                except OSError:
                    continue
    except OSError:
        return total
    return total


@router.get("/cache/stats", response_model=CacheStatsResponse)
def get_cache_stats(request: Request) -> CacheStatsResponse:
    work_dirs = request.app.state.work_dirs
    cache_dir: Path = work_dirs.cache_dir.resolve()
    media_dir: Path = work_dirs.media_dir.resolve()
    count = 0
    total_bytes = 0
    for item in _iter_cached_media_files(cache_dir):
        try:
            total_bytes += item.stat().st_size
            count += 1
        except OSError:
            continue
    total_bytes += _measure_scratch_video_bytes(media_dir)
    return CacheStatsResponse(
        count=count,
        totalBytes=total_bytes,
        workDir=str(work_dirs.root),
    )


@router.delete("/cache", response_model=ClearCacheResponse)
def clear_render_cache(request: Request) -> ClearCacheResponse:
    work_dirs = request.app.state.work_dirs
    cache_dir: Path = work_dirs.cache_dir.resolve()
    media_dir: Path = work_dirs.media_dir.resolve()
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

    _, scratch_freed_bytes = purge_partial_video_cache(media_dir)
    freed_bytes += scratch_freed_bytes
    return ClearCacheResponse(deletedCount=deleted_count, freedBytes=freed_bytes)


@router.get("/{media_filename}")
def get_rendered_media(
    media_filename: str,
    request: Request,
    download: int = Query(default=0, description="Set to 1 to force attachment download"),
    filename: str | None = Query(default=None, description="Optional filename when downloading"),
) -> FileResponse:
    lang = resolve_lang(request)
    match = _VALID_MEDIA_FILENAME_RE.fullmatch(media_filename)
    if match is None:
        raise HTTPException(
            status_code=400,
            detail=tr(lang, "Invalid media identifier or format", "无效的媒体标识或文件格式"),
        )

    content_hash, ext = match.group(1), match.group(2)
    media_type = _MEDIA_TYPES[ext]

    cache_dir: Path = request.app.state.work_dirs.cache_dir.resolve()
    target = (cache_dir / f"{content_hash}.{ext}").resolve()

    if target.parent != cache_dir:
        raise HTTPException(
            status_code=400,
            detail=tr(lang, "Invalid media path", "非法路径访问"),
        )

    if not target.is_file():
        raise HTTPException(
            status_code=404,
            detail=tr(lang, "Media file not found or expired", "视频或图片文件不存在或已过期"),
        )

    try:
        os.utime(target, None)
    except OSError:
        pass

    headers: dict[str, str] = {
        "Cache-Control": "public, max-age=31536000, immutable",
    }
    if download == 1:
        ascii_name, utf8_name = _sanitize_download_filename(filename, content_hash, ext)
        headers["Content-Disposition"] = (
            f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(utf8_name)}"
        )

    return FileResponse(
        path=target,
        media_type=media_type,
        headers=headers,
    )
