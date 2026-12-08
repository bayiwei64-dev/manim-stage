"""L1 content-addressed render cache: SHA-256 keying, atomic publish, and mtime LRU eviction."""

from __future__ import annotations

import hashlib
import os
import shutil
from pathlib import Path

from app.config import CACHE_MAX_BYTES, CACHE_MAX_FILES
from app.models.render import AspectRatio, OutputFormat

CACHED_MEDIA_SUFFIXES: frozenset[str] = frozenset({".mp4", ".gif", ".webm", ".png"})


def compute_content_hash(
    code: str,
    quality: str,
    manim_version: str,
    disable_cache_bypass: str = "",
    aspect_ratio: AspectRatio = "16:9",
    output_format: OutputFormat = "mp4",
    transparent: bool = False,
) -> str:
    """Compute a deterministic 64-char SHA-256 hex digest for L1 render caching.

    All render-affecting dimensions (code, quality, aspect ratio, format, transparency, and
    installed Manim CE version) are null-delimited so upgrades or format changes never serve
    stale artifacts. When cache bypass is requested, a unique per-job token forces a miss.
    """
    payload = (
        f"{code}\0{quality}\0{aspect_ratio}\0{output_format}\0{int(transparent)}"
        f"\0{manim_version}\0{disable_cache_bypass}"
    ).encode()
    return hashlib.sha256(payload).hexdigest()


class RenderCache:
    """Disk-backed L1 media cache with atomic publishing and mtime-based LRU pruning."""

    def __init__(
        self,
        cache_dir: Path,
        max_files: int = CACHE_MAX_FILES,
        max_bytes: int = CACHE_MAX_BYTES,
    ) -> None:
        self._cache_dir = cache_dir
        self._max_files = max_files
        self._max_bytes = max_bytes

    def lookup(self, content_hash: str, ext: OutputFormat) -> Path | None:
        """Return cached media file if present and non-empty, refreshing mtime for LRU."""
        cached_file = self._cache_dir / f"{content_hash}.{ext}"
        try:
            if not cached_file.is_file() or cached_file.stat().st_size <= 0:
                return None
        except OSError:
            return None

        try:
            os.utime(cached_file, None)
        except OSError:
            pass
        return cached_file

    def atomic_publish(
        self,
        source_file: Path,
        content_hash: str,
        job_id: str,
        ext: OutputFormat = "mp4",
    ) -> Path:
        """Atomically publish a rendered artifact into cache_dir and enforce LRU limits.

        Writing to a sibling ``.tmp_*`` file before ``os.replace`` guarantees concurrent
        ``GET /api/media/{hash}.{ext}`` readers never observe a half-copied video or image.
        """
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        tmp_path = self._cache_dir / f".tmp_{job_id}.{ext}"
        final_path = self._cache_dir / f"{content_hash}.{ext}"

        try:
            shutil.copyfile(source_file, tmp_path)
            os.replace(tmp_path, final_path)
        finally:
            if tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass

        self.prune()
        return final_path

    def prune(self) -> None:
        """Keep at most ``max_files`` and ``max_bytes`` in cache_dir using mtime LRU order."""
        media_files: list[tuple[float, int, Path]] = []
        try:
            for item in self._cache_dir.iterdir():
                if (
                    not item.is_file()
                    or item.suffix.lower() not in CACHED_MEDIA_SUFFIXES
                    or item.name.startswith(".tmp_")
                ):
                    continue
                try:
                    st = item.stat()
                    media_files.append((st.st_mtime, st.st_size, item))
                except OSError:
                    continue
        except OSError:
            return

        media_files.sort(key=lambda entry: entry[0], reverse=True)

        kept_count = 0
        kept_bytes = 0
        for _, size, path in media_files:
            # Always keep the newest artifact (kept_count == 0) even if it alone exceeds
            # max_bytes so a large HD export is never deleted immediately after publishing.
            if kept_count < self._max_files and (
                kept_count == 0 or kept_bytes + size <= self._max_bytes
            ):
                kept_count += 1
                kept_bytes += size
            else:
                try:
                    path.unlink()
                except OSError:
                    pass
