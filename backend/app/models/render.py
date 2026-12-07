"""Render job request, response, and status models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.models.error import RenderError

RenderQuality = Literal["draft", "preview", "hd720", "hd1080"]
RenderJobStatus = Literal["queued", "running", "cached", "done", "error", "cancelled"]


class RenderRequest(BaseModel):
    """Payload accepted by POST /api/render."""

    code: str = Field(..., min_length=1, max_length=250_000)
    sceneClassName: str = Field(default="GeneratedScene", min_length=1, max_length=128)
    quality: RenderQuality = "preview"
    requiresLatex: bool = False
    disableCache: bool = False


class RenderSubmitResponse(BaseModel):
    """Immediate response returned by POST /api/render."""

    jobId: str
    status: RenderJobStatus
    cacheHit: bool
    contentHash: str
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
    videoUrl: str | None = None
    durationMs: int | None = None
    error: RenderError | None = None


class CancelRenderResponse(BaseModel):
    """Response returned by DELETE /api/render/{jobId}."""

    jobId: str
    cancelled: bool
    status: RenderJobStatus
