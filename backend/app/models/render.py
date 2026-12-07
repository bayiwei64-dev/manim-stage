"""Render job request, response, status, and cache management models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.models.error import RenderError

RenderQuality = Literal["draft", "preview", "hd720", "hd1080"]
AspectRatio = Literal["16:9", "9:16", "1:1"]
OutputFormat = Literal["mp4", "gif", "webm", "png"]
RenderJobStatus = Literal["queued", "running", "cached", "done", "error", "cancelled"]


class RenderRequest(BaseModel):
    """Payload accepted by POST /api/render."""

    code: str = Field(..., min_length=1, max_length=250_000)
    sceneClassName: str = Field(default="GeneratedScene", min_length=1, max_length=128)
    quality: RenderQuality = "preview"
    aspectRatio: AspectRatio = "16:9"
    outputFormat: OutputFormat = "mp4"
    transparent: bool = False
    requiresLatex: bool = False
    disableCache: bool = False


class RenderSubmitResponse(BaseModel):
    """Immediate response returned by POST /api/render."""

    jobId: str
    status: RenderJobStatus
    cacheHit: bool
    contentHash: str
    outputFormat: OutputFormat = "mp4"
    transparent: bool = False
    videoUrl: str | None = None
    durationMs: int | None = None
    error: RenderError | None = None


class RenderJobSnapshot(BaseModel):
    """Current state snapshot returned by GET /api/render/{jobId}."""

    jobId: str
    status: RenderJobStatus
    progress: int = Field(default=0, ge=0, le=100)
    stage: str = ""
    cacheHit: bool = False
    contentHash: str
    outputFormat: OutputFormat = "mp4"
    transparent: bool = False
    videoUrl: str | None = None
    durationMs: int | None = None
    error: RenderError | None = None


class CancelRenderResponse(BaseModel):
    """Response returned by DELETE /api/render/{jobId}."""

    jobId: str
    cancelled: bool
    status: RenderJobStatus


class CacheStatsResponse(BaseModel):
    """Summary returned by GET /api/media/cache/stats."""

    count: int
    totalBytes: int
    workDir: str


class ClearCacheResponse(BaseModel):
    """Result returned by DELETE /api/media/cache."""

    deletedCount: int
    freedBytes: int
