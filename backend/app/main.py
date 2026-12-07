"""FastAPI application entry point for Manim Studio local backend."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from app.config import ALLOWED_ORIGINS, APP_VERSION, WorkDirs, ensure_work_dirs
from app.models.error import RenderError
from app.routers import env as env_router
from app.routers import media as media_router
from app.routers import render as render_router
from app.services.env_doctor import EnvDoctor
from app.services.render_manager import RenderManager


def create_app(
    work_dirs: WorkDirs | None = None,
    env_doctor: EnvDoctor | None = None,
    render_manager: RenderManager | None = None,
) -> FastAPI:
    """Create and wire a configured FastAPI application instance."""
    resolved_dirs = work_dirs or ensure_work_dirs()
    resolved_doctor = env_doctor or EnvDoctor(work_dirs_provider=lambda: resolved_dirs)
    resolved_manager = render_manager or RenderManager(
        work_dirs=resolved_dirs,
        env_doctor=resolved_doctor,
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        ensure_work_dirs(application.state.work_dirs.root)
        try:
            yield
        finally:
            application.state.render_manager.shutdown()

    application = FastAPI(
        title="Manim Studio Local Backend",
        version=APP_VERSION,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    application.state.work_dirs = resolved_dirs
    application.state.env_doctor = resolved_doctor
    application.state.render_manager = resolved_manager

    application.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        first_err = exc.errors()[0] if exc.errors() else {}
        loc = ".".join(str(p) for p in first_err.get("loc", []))
        msg = str(first_err.get("msg", "请求参数格式不正确"))
        structured = RenderError(
            category="syntax",
            lineNumber=None,
            title="请求参数校验失败",
            detail=f"{loc}: {msg}" if loc else msg,
            suggestion="请检查提交的场景代码、类名或画质预设参数是否有效。",
            rawLog=str(exc.errors()),
        )
        return JSONResponse(
            status_code=422,
            content={
                "detail": structured.title,
                "error": structured.model_dump(),
            },
        )

    @application.get("/docs", include_in_schema=False)
    def redirect_docs() -> RedirectResponse:
        return RedirectResponse(url="/api/docs")

    @application.get("/api/health", tags=["health"])
    def health_check() -> dict[str, Any]:
        return {"ok": True, "version": APP_VERSION}

    application.include_router(env_router.router)
    application.include_router(render_router.router)
    application.include_router(media_router.router)

    return application


app = create_app()
