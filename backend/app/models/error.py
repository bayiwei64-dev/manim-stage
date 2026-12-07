"""Structured render and preflight error models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ErrorCategory = Literal[
    "syntax",
    "latex",
    "runtime",
    "env",
    "timeout",
    "cancelled",
    "unknown",
]


class RenderError(BaseModel):
    """User-friendly structured error returned to the frontend."""

    category: ErrorCategory
    lineNumber: int | None = None
    title: str
    detail: str
    suggestion: str
    rawLog: str = Field(default="")
