"""Headless module entrypoint for launching Poseidon's Starlette + WebSocket backend."""

from __future__ import annotations

import argparse
from pathlib import Path

import uvicorn

from poseidon.config import Settings
from poseidon.web.server import create_web_app


def main(argv: list[str] | None = None) -> None:
    """Start the Poseidon Starlette/WebSocket server on 127.0.0.1 for Desktop or Web UI."""
    parser = argparse.ArgumentParser(description="Run Poseidon Web/Desktop backend server.")
    parser.add_argument("--workspace", default=".", help="Workspace directory path.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host address.")
    parser.add_argument("--port", type=int, default=2701, help="Bind TCP port.")
    parser.add_argument("--model", default=None, help="Optional model override.")
    parser.add_argument("--plan", action="store_true", help="Start in read-only Plan Mode.")
    parser.add_argument("--yes", action="store_true", help="Auto-approve diff edits.")
    parser.add_argument("--keep-alive", action="store_true", help="Disable idle auto-shutdown.")
    args = parser.parse_args(argv)

    settings = Settings()
    workspace_path = Path(args.workspace).expanduser().resolve()
    app = create_web_app(
        workspace=workspace_path,
        settings=settings,
        model=args.model,
        plan_mode=args.plan,
        auto_approve=args.yes,
        auto_shutdown_seconds=None if args.keep_alive else 8.0,
    )
    uvicorn.run(app, host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
