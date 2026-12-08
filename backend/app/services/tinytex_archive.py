"""Safe archive extraction helpers (zip-slip / tar-slip defense) for TinyTeX installation."""

from __future__ import annotations

import os
import shutil
import tarfile
import threading
import zipfile
from collections.abc import Callable
from pathlib import Path

ARCHIVE_COPY_CHUNK_BYTES = 64 * 1024


class ArchiveExtractionCancelled(Exception):
    """Raised when cooperative cancellation fires during archive extraction."""


def validate_archive_member_path(member_name: str, dest_root: Path) -> Path:
    """Ensure an archive member extracts strictly inside dest_root (zip-slip/tar-slip defense)."""
    if not member_name or "\x00" in member_name:
        raise ValueError(f"Unsafe archive entry path: {member_name!r}")

    normalized = member_name.replace("\\", "/")
    if normalized.startswith("/") or (len(normalized) >= 2 and normalized[1] == ":"):
        raise ValueError(f"Absolute path not allowed in archive: {member_name!r}")

    parts = [p for p in normalized.split("/") if p and p != "."]
    if any(p == ".." for p in parts):
        raise ValueError(f"Path traversal not allowed in archive: {member_name!r}")

    target = (dest_root.joinpath(*parts) if parts else dest_root).resolve()
    if not target.is_relative_to(dest_root):
        raise ValueError(f"Archive entry escapes target directory: {member_name!r}")
    return target


def safe_extract_zip(
    archive_path: Path,
    dest_dir: Path,
    cancel_event: threading.Event | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> None:
    """Safely extract a .zip archive into dest_dir while preventing zip-slip attacks."""
    dest_root = dest_dir.resolve()
    dest_root.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(archive_path, "r") as zf:
        members = zf.infolist()
        total = max(len(members), 1)
        for idx, info in enumerate(members, start=1):
            if cancel_event is not None and cancel_event.is_set():
                raise ArchiveExtractionCancelled()

            target = validate_archive_member_path(info.filename, dest_root)
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info, "r") as src, target.open("wb") as dst:
                    shutil.copyfileobj(src, dst, length=ARCHIVE_COPY_CHUNK_BYTES)
                unix_mode = (info.external_attr >> 16) & 0o777
                if os.name != "nt" and unix_mode:
                    try:
                        os.chmod(target, unix_mode)
                    except OSError:
                        pass

            if on_progress is not None and (idx == total or idx % 25 == 0):
                on_progress(idx, total)


def safe_extract_tar(
    archive_path: Path,
    dest_dir: Path,
    cancel_event: threading.Event | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> None:
    """Safely extract a .tar.xz / .tgz / .tar.gz archive into dest_dir while preventing tar-slip."""
    dest_root = dest_dir.resolve()
    dest_root.mkdir(parents=True, exist_ok=True)

    with tarfile.open(archive_path, "r:*") as tf:
        members = tf.getmembers()
        total = max(len(members), 1)
        for idx, member in enumerate(members, start=1):
            if cancel_event is not None and cancel_event.is_set():
                raise ArchiveExtractionCancelled()

            if member.isdev() or member.isfifo():
                raise ValueError(f"Special device entry not allowed in archive: {member.name!r}")

            target = validate_archive_member_path(member.name, dest_root)
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            elif member.isfile():
                target.parent.mkdir(parents=True, exist_ok=True)
                extracted = tf.extractfile(member)
                if extracted is not None:
                    with extracted, target.open("wb") as dst:
                        shutil.copyfileobj(extracted, dst, length=ARCHIVE_COPY_CHUNK_BYTES)
                if os.name != "nt" and member.mode:
                    try:
                        os.chmod(target, member.mode & 0o777)
                    except OSError:
                        pass
            elif member.issym():
                link_target = (target.parent / member.linkname).resolve()
                if not link_target.is_relative_to(dest_root):
                    raise ValueError(
                        f"Unsafe symlink in archive: {member.name!r} -> {member.linkname!r}"
                    )
                target.parent.mkdir(parents=True, exist_ok=True)
                if target.exists() or target.is_symlink():
                    target.unlink()
                os.symlink(member.linkname, target)
            elif member.islnk():
                link_target = validate_archive_member_path(member.linkname, dest_root)
                target.parent.mkdir(parents=True, exist_ok=True)
                if target.exists() or target.is_symlink():
                    target.unlink()
                os.link(link_target, target)

            if on_progress is not None and (idx == total or idx % 25 == 0):
                on_progress(idx, total)


def unwrap_extracted_root(staging_dir: Path) -> Path:
    """Unwrap a single top-level TinyTeX/.TinyTeX folder if the archive nested everything inside it."""
    if (staging_dir / "bin").is_dir():
        return staging_dir
    entries = [p for p in staging_dir.iterdir() if p.name != "__MACOSX"]
    if len(entries) == 1 and entries[0].is_dir():
        return entries[0]
    for preferred in ("TinyTeX", ".TinyTeX"):
        candidate = staging_dir / preferred
        if candidate.is_dir():
            return candidate
    return staging_dir
