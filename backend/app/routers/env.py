"""Environment doctor & on-demand TinyTeX endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request

from app.i18n import resolve_lang
from app.models.env import EnvCheckResponse, TinyTexStatusResponse
from app.services.env_doctor import EnvDoctor
from app.services.tinytex_installer import TinyTexInstaller

router = APIRouter(prefix="/api/env", tags=["env"])


def _get_env_doctor(request: Request) -> EnvDoctor:
    return request.app.state.env_doctor


def _get_tinytex_installer(request: Request) -> TinyTexInstaller:
    return request.app.state.tinytex_installer


@router.get("", response_model=EnvCheckResponse)
def get_env_status(
    request: Request,
    refresh: bool = Query(default=False, description="Force fresh probe of local tools"),
) -> EnvCheckResponse:
    lang = resolve_lang(request)
    return _get_env_doctor(request).check(refresh=refresh, lang=lang)


@router.post("/recheck", response_model=EnvCheckResponse)
def recheck_env_status(request: Request) -> EnvCheckResponse:
    lang = resolve_lang(request)
    return _get_env_doctor(request).check(refresh=True, lang=lang)


@router.get("/tinytex/status", response_model=TinyTexStatusResponse)
def get_tinytex_status(request: Request) -> TinyTexStatusResponse:
    lang = resolve_lang(request)
    return _get_tinytex_installer(request).get_status(lang=lang)


@router.post("/tinytex/install", response_model=TinyTexStatusResponse)
def start_tinytex_install(request: Request) -> TinyTexStatusResponse:
    lang = resolve_lang(request)
    return _get_tinytex_installer(request).start_install(lang=lang)


@router.delete("/tinytex/install", response_model=TinyTexStatusResponse)
def cancel_tinytex_install(request: Request) -> TinyTexStatusResponse:
    lang = resolve_lang(request)
    return _get_tinytex_installer(request).cancel_install(lang=lang)
