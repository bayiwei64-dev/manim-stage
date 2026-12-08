"""Single-port `manim-stage` CLI entry point."""

from __future__ import annotations

import argparse
import os
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

import uvicorn

from app.config import APP_NAME, APP_VERSION, DEFAULT_HOST, DEFAULT_PORT
from app.main import create_app


def _open_browser_when_ready(host: str, port: int, timeout_seconds: float = 15.0) -> None:
    browse_host = "127.0.0.1" if host in ("0.0.0.0", "::", "") else host
    health_url = f"http://{browse_host}:{port}/api/health"
    app_url = f"http://{browse_host}:{port}/"
    deadline = time.monotonic() + timeout_seconds

    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(health_url, timeout=1.0) as resp:
                if resp.status == 200:
                    webbrowser.open(app_url)
                    return
        except (urllib.error.URLError, OSError, TimeoutError):
            time.sleep(0.25)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="manim-stage",
        description=f"{APP_NAME} v{APP_VERSION} — Local-first visual workbench for Manim CE",
    )
    parser.add_argument(
        "--host",
        default=DEFAULT_HOST,
        help=f"Bind address (default: {DEFAULT_HOST})",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help=f"Listen port (default: {DEFAULT_PORT})",
    )
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="Do not automatically open the browser after startup",
    )
    parser.add_argument(
        "--static-dir",
        type=Path,
        default=None,
        help="Optional directory containing built frontend index.html and assets/",
    )
    return parser


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    os.environ["MANIM_STAGE_PORT"] = str(args.port)
    application = create_app(static_dir=args.static_dir)

    if not args.no_browser:
        opener = threading.Thread(
            target=_open_browser_when_ready,
            args=(args.host, args.port),
            name="manim-stage-browser-opener",
            daemon=True,
        )
        opener.start()

    uvicorn.run(application, host=args.host, port=args.port)


if __name__ == "__main__":
    main()
