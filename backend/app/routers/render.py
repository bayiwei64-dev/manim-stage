"""Render job submission, SSE streaming, snapshot, and cancellation endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse

from app.i18n import resolve_lang, tr
from app.models.render import (
    CancelRenderResponse,
    RenderJobSnapshot,
    RenderRequest,
    RenderSubmitResponse,
)
from app.services.env_doctor import EnvDoctor
from app.services.preflight import preflight_check
from app.services.render_manager import RenderManager

router = APIRouter(prefix="/api/render", tags=["render"])


def _get_render_manager(request: Request) -> RenderManager:
    return request.app.state.render_manager


def _get_env_doctor(request: Request) -> EnvDoctor:
    return request.app.state.env_doctor


@router.post("", response_model=RenderSubmitResponse)
def submit_render(payload: RenderRequest, request: Request) -> RenderSubmitResponse | JSONResponse:
    lang = resolve_lang(request)
    env_status = _get_env_doctor(request).check(refresh=False, lang=lang)
    preflight_error = preflight_check(
        code=payload.code,
        scene_class_name=payload.sceneClassName,
        requires_latex=payload.requiresLatex,
        env_status=env_status,
        output_format=payload.outputFormat,
        transparent=payload.transparent,
        lang=lang,
    )
    if preflight_error is not None:
        return JSONResponse(
            status_code=422,
            content={
                "detail": preflight_error.title,
                "error": preflight_error.model_dump(),
            },
        )

    return _get_render_manager(request).submit(payload, lang=lang)


@router.get("/{job_id}", response_model=RenderJobSnapshot)
def get_render_job(job_id: str, request: Request) -> RenderJobSnapshot:
    lang = resolve_lang(request)
    snapshot = _get_render_manager(request).get_snapshot(job_id)
    if snapshot is None:
        raise HTTPException(
            status_code=404,
            detail=tr(lang, "Render job not found", "找不到指定的渲染任务"),
        )
    return snapshot


@router.get("/{job_id}/events")
async def stream_render_events(job_id: str, request: Request) -> StreamingResponse:
    lang = resolve_lang(request)
    manager = _get_render_manager(request)
    if manager.get_job(job_id) is None:
        raise HTTPException(
            status_code=404,
            detail=tr(lang, "Render job not found", "找不到指定的渲染任务"),
        )

    return StreamingResponse(
        manager.stream_events(job_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.delete("/{job_id}", response_model=CancelRenderResponse)
def cancel_render_job(job_id: str, request: Request) -> CancelRenderResponse:
    lang = resolve_lang(request)
    result = _get_render_manager(request).cancel(job_id, reason="user_cancelled")
    if result is None:
        raise HTTPException(
            status_code=404,
            detail=tr(lang, "Render job not found", "找不到指定的渲染任务"),
        )
    return result
