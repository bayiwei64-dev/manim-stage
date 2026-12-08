"""Localhost security boundary middlewares: DNS rebinding Host allowlist and Write-API guard.

Threat model: ManimStage executes arbitrary Python/Manim scene code locally on behalf of the
desktop or browser UI. Even when bound to 127.0.0.1, any malicious webpage open in the user's
browser can attempt to reach localhost via DNS rebinding or cross-origin POST/DELETE requests.
Two layered middlewares close those paths without requiring user-managed auth tokens:
1. ``HostAllowlistMiddleware`` (outermost): blocks DNS rebinding before CORS or routing runs.
2. ``WriteApiGuardMiddleware`` (innermost): enforces custom header + strict Origin allowlist
   + JSON Content-Type on mutating ``/api/*`` calls, while leaving GET/HEAD/OPTIONS open for
   ``EventSource`` SSE, ``<video>``, and ``<img>`` elements that cannot send custom headers.
"""

from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.config import ALLOWED_HOSTS, get_allowed_origins
from app.i18n import resolve_lang, tr

CLIENT_HEADER_NAME = "X-ManimStage-Client"
CLIENT_HEADER_EXPECTED = "1"


def _extract_hostname(host_header: str) -> str | None:
    """Extract normalized lowercase hostname (without port) from an HTTP Host header."""
    raw = host_header.strip().lower()
    if not raw or any(ch in raw for ch in (" ", "\t", "/", "\\", "@")):
        return None

    if raw.startswith("["):
        end_idx = raw.find("]")
        if end_idx == -1:
            return None
        ipv6_host = raw[1:end_idx]
        remainder = raw[end_idx + 1 :]
        if remainder:
            if not remainder.startswith(":") or not remainder[1:].isdigit():
                return None
        return ipv6_host

    if ":" in raw:
        host_part, port_part = raw.rsplit(":", 1)
        if not port_part.isdigit():
            return None
        return host_part

    return raw


class HostAllowlistMiddleware(BaseHTTPMiddleware):
    """Reject requests with non-localhost Host headers to defend against DNS rebinding.

    Why Tauri origins (``tauri.localhost``) are intentionally excluded from ``ALLOWED_HOSTS``:
    the Tauri WebView loads its frontend from ``tauri.localhost`` (so it appears in ``Origin``),
    but every HTTP request to the Python sidecar targets ``127.0.0.1:<port>`` (the ``Host``).
    Keeping ``ALLOWED_HOSTS`` strictly loopback ensures external domains rebound to 127.0.0.1
    are rejected immediately regardless of dynamic sidecar port selection.
    """

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        host_header = request.headers.get("host", "")
        hostname = _extract_hostname(host_header)
        if hostname is None or hostname not in ALLOWED_HOSTS:
            return JSONResponse(
                status_code=400,
                content={
                    "detail": "Forbidden Host header. ManimStage only accepts localhost connections.",
                    "error": {
                        "category": "env",
                        "lineNumber": None,
                        "title": "Blocked non-localhost Host header",
                        "detail": f"Host '{host_header}' is not in the local allowlist.",
                        "suggestion": "Access ManimStage via http://127.0.0.1:8765 or http://localhost:5173.",
                        "rawLog": "",
                    },
                },
            )
        return await call_next(request)


class WriteApiGuardMiddleware(BaseHTTPMiddleware):
    """Guard mutating /api/* requests (POST / DELETE) against cross-origin CSRF and raw form posts.

    GET, HEAD, and OPTIONS are never blocked so EventSource SSE, <video>, <img>, and CORS preflights
    continue to work seamlessly.
    """

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        method = request.method.upper()
        path = request.url.path

        if not path.startswith("/api/") or method not in ("POST", "DELETE"):
            return await call_next(request)

        lang = resolve_lang(request)

        # 1. Require explicit custom client header.
        # Why: browsers never allow simple cross-origin HTML <form> or navigator.sendBeacon
        # requests to set custom headers; any cross-origin JS fetch setting it triggers a CORS
        # preflight that rejects non-allowlisted origins before the write handler executes.
        client_flag = request.headers.get(CLIENT_HEADER_NAME, "").strip()
        if client_flag != CLIENT_HEADER_EXPECTED:
            return JSONResponse(
                status_code=403,
                content={
                    "detail": tr(
                        lang,
                        f"Missing required {CLIENT_HEADER_NAME}: 1 header.",
                        f"缺少必需的安全请求头 {CLIENT_HEADER_NAME}: 1。",
                    ),
                    "error": {
                        "category": "env",
                        "lineNumber": None,
                        "title": tr(lang, "Forbidden write request", "请求被本地安全策略拦截"),
                        "detail": tr(
                            lang,
                            f"Write APIs require header `{CLIENT_HEADER_NAME}: 1`.",
                            f"写操作接口需要携带 `{CLIENT_HEADER_NAME}: 1` 请求头。",
                        ),
                        "suggestion": tr(
                            lang,
                            "Send requests from the ManimStage UI or include the client header.",
                            "请通过 ManimStage 界面发起操作，或在本地客户端中附带该请求头。",
                        ),
                        "rawLog": "",
                    },
                },
            )

        # 2. If Origin header is present, it MUST strictly match the dynamic loopback + Tauri
        # allowlist (including the active MANIM_STAGE_PORT chosen by CLI or desktop sidecar).
        # Exact normalized matching prevents prefix-spoofing such as `http://127.0.0.1.evil.com`.
        origin = request.headers.get("origin", "").strip().rstrip("/")
        if origin:
            allowed_lower = {o.lower().rstrip("/") for o in get_allowed_origins()}
            if origin.lower() not in allowed_lower:
                return JSONResponse(
                    status_code=403,
                    content={
                        "detail": tr(
                            lang,
                            f"Origin '{origin}' is not allowed.",
                            f"来源站点 '{origin}' 不在本地白名单中。",
                        ),
                        "error": {
                            "category": "env",
                            "lineNumber": None,
                            "title": tr(lang, "Forbidden Origin", "非法跨站来源被拒绝"),
                            "detail": tr(
                                lang,
                                f"Origin '{origin}' is not permitted to invoke local ManimStage write APIs.",
                                f"来源 '{origin}' 无权调用本地 ManimStage 渲染或缓存清理接口。",
                            ),
                            "suggestion": tr(
                                lang,
                                "Open ManimStage directly from http://127.0.0.1:8765 or http://127.0.0.1:5173.",
                                "请通过 http://127.0.0.1:8765 或 http://127.0.0.1:5173 访问 ManimStage。",
                            ),
                            "rawLog": "",
                        },
                    },
                )

        # 3. POST /api/render strictly requires application/json Content-Type.
        # Defense-in-depth against text/plain or form-encoded cross-site payloads that bypass
        # CORS preflight if a future client ever relaxes header rules.
        if method == "POST" and path.rstrip("/") == "/api/render":
            content_type = request.headers.get("content-type", "").strip().lower()
            if not content_type.startswith("application/json"):
                return JSONResponse(
                    status_code=415,
                    content={
                        "detail": tr(
                            lang,
                            "POST /api/render requires Content-Type: application/json.",
                            "POST /api/render 必须使用 Content-Type: application/json。",
                        ),
                        "error": {
                            "category": "syntax",
                            "lineNumber": None,
                            "title": tr(lang, "Unsupported Media Type", "不支持的请求内容类型"),
                            "detail": tr(
                                lang,
                                f"Received Content-Type '{content_type or '(empty)'}', expected 'application/json'.",
                                f"收到 Content-Type '{content_type or '(空)'}'，期望 'application/json'。",
                            ),
                            "suggestion": tr(
                                lang,
                                "Send a JSON request body with `Content-Type: application/json`.",
                                "请以 JSON 格式发送请求体并设置 `Content-Type: application/json`。",
                            ),
                            "rawLog": "",
                        },
                    },
                )

        return await call_next(request)
