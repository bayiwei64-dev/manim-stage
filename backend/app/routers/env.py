"""Environment doctor endpoints: GET /api/env and POST /api/env/recheck."""

from __future__ import annotations

from fastapi import APIRouter, Query, Request

from app.i18n import resolve_lang
from app.models.env import EnvCheckResponse
from app.services.env_doctor import EnvDoctor

router = APIRouter(prefix="/api/env", tags=["env"])


def _get_env_doctor(request: Request) -> EnvDoctor:
    return request.app.state.env_doctor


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
