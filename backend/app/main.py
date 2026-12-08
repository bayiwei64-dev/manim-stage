"""FastAPI application entry point for ManimStage local backend and single-port SPA."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.config import (
    APP_NAME,
    APP_VERSION,
    WorkDirs,
    ensure_work_dirs,
    get_allowed_origins,
    resolve_static_dir,
)
from app.i18n import resolve_lang, tr
from app.models.error import RenderError
from app.routers import env as env_router
from app.routers import media as media_router
from app.routers import render as render_router
from app.security import HostAllowlistMiddleware, WriteApiGuardMiddleware
from app.services.env_doctor import EnvDoctor
from app.services.render_manager import RenderManager
from app.services.tinytex_installer import TinyTexInstaller


def create_app(
    work_dirs: WorkDirs | None = None,
    env_doctor: EnvDoctor | None = None,
    render_manager: RenderManager | None = None,
    static_dir: Path | None = None,
    tinytex_installer: TinyTexInstaller | None = None,
) -> FastAPI:
    """Create and wire a configured FastAPI application instance."""
    resolved_dirs = work_dirs or ensure_work_dirs()
    resolved_doctor = env_doctor or EnvDoctor(work_dirs_provider=lambda: resolved_dirs)
    resolved_manager = render_manager or RenderManager(
        work_dirs=resolved_dirs,
        env_doctor=resolved_doctor,
    )
    resolved_tinytex = tinytex_installer or TinyTexInstaller(env_doctor=resolved_doctor)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        ensure_work_dirs(application.state.work_dirs.root)
        try:
            yield
        finally:
            application.state.tinytex_installer.shutdown()
            application.state.render_manager.shutdown()

    application = FastAPI(
        title=f"{APP_NAME} Local Backend",
        version=APP_VERSION,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    application.state.work_dirs = resolved_dirs
    application.state.env_doctor = resolved_doctor
    application.state.render_manager = resolved_manager
    application.state.tinytex_installer = resolved_tinytex

    # Middleware order (Starlette runs last-added outermost):
    # HostAllowlistMiddleware (outermost) -> CORSMiddleware -> WriteApiGuardMiddleware (innermost)
    application.add_middleware(WriteApiGuardMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=get_allowed_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["X-ManimStage-Client", "X-ManimStage-Lang", "Content-Type"],
    )
    application.add_middleware(HostAllowlistMiddleware)

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        lang = resolve_lang(request)
        first_err = exc.errors()[0] if exc.errors() else {}
        loc = ".".join(str(p) for p in first_err.get("loc", []))
        msg = str(first_err.get("msg", tr(lang, "Invalid request payload", "请求参数格式不正确")))
        structured = RenderError(
            category="syntax",
            lineNumber=None,
            title=tr(lang, "Request validation failed", "请求参数校验失败"),
            detail=f"{loc}: {msg}" if loc else msg,
            suggestion=tr(
                lang,
                "Check the submitted scene code, class name, quality, aspect ratio, or output format.",
                "请检查提交的场景代码、类名、画质或输出格式参数是否有效。",
            ),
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
        return {"status": "ok", "ok": True, "version": APP_VERSION, "name": APP_NAME}

    application.include_router(env_router.router)
    application.include_router(render_router.router)
    application.include_router(media_router.router)

    # Single-port SPA serving: mount ONLY /assets and explicit GET / (never mount "/" globally!)
    resolved_static = resolve_static_dir(static_dir)
    application.state.static_dir = resolved_static
    if resolved_static is not None:
        assets_dir = resolved_static / "assets"
        if assets_dir.is_dir():
            application.mount(
                "/assets",
                StaticFiles(directory=str(assets_dir)),
                name="spa-assets",
            )

        index_html = resolved_static / "index.html"

        @application.get("/", include_in_schema=False)
        def serve_spa_index() -> FileResponse:
            return FileResponse(
                path=index_html,
                media_type="text/html",
                headers={"Cache-Control": "no-cache"},
            )

    return application


app = create_app()
