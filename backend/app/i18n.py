"""Bilingual localization helpers (`en` default, `zh` Chinese) driven by X-ManimStage-Lang."""

from __future__ import annotations

from typing import Literal

from fastapi import Request

Lang = Literal["en", "zh"]
DEFAULT_LANG: Lang = "en"
LANG_HEADER_NAME = "X-ManimStage-Lang"


def resolve_lang(source: Request | str | None = None) -> Lang:
    """Resolve response language (`en` default, `zh` when header/value starts with `zh`)."""
    raw: str | None = None
    if isinstance(source, Request):
        raw = source.headers.get(LANG_HEADER_NAME) or source.query_params.get("lang")
    elif isinstance(source, str):
        raw = source

    if raw and raw.strip().lower().startswith("zh"):
        return "zh"
    return DEFAULT_LANG


def tr(lang: Lang, en: str, zh: str) -> str:
    """Select localized string for the requested language."""
    return zh if lang == "zh" else en
