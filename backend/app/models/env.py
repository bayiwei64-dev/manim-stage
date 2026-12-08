"""Environment doctor response schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

ToolStatus = Literal["ok", "missing", "warning", "na"]


class ToolCheckResult(BaseModel):
    """Diagnostic status for a single local toolchain dependency."""

    name: str
    status: ToolStatus
    version: str | None = None
    path: str | None = None
    detail: str
    fixCommand: str | None = None


class EnvToolsMap(BaseModel):
    """Complete map of local dependencies checked by Env Doctor."""

    python: ToolCheckResult
    manim: ToolCheckResult
    ffmpeg: ToolCheckResult
    latex: ToolCheckResult
    dvisvgm: ToolCheckResult
    miktexAutoInstall: ToolCheckResult


class EnvCheckResponse(BaseModel):
    """Top-level response for GET /api/env and POST /api/env/recheck."""

    readyForBasic: bool
    readyForLatex: bool
    workDir: str
    workDirAsciiOk: bool
    platform: str
    tools: EnvToolsMap


TinyTexState = Literal[
    "idle",
    "downloading",
    "extracting",
    "configuring",
    "installed",
    "error",
]


class TinyTexStatusResponse(BaseModel):
    """Status payload for GET/POST/DELETE /api/env/tinytex/* endpoints."""

    state: TinyTexState
    progress: int
    stage: str
    message: str
    installDir: str
    installed: bool
    error: str | None = None
