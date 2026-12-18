# Contributing to Poseidon

Thank you for your interest in contributing to Poseidon!

## Repository Layout

- `src/poseidon/` — Core Python engine (`core/`, `tools/`, `indexing/`, `mcp/`, `llm/`, `sandbox/`, `cli/`, `web/`)
- `tests/` — Python unit & API test suite (`pytest`)
- `desktop/` — Native Tauri v2 (Rust) + React 19 + TypeScript + Tailwind v4 desktop app & unified Web UI source
- `src/poseidon/web/static/webapp/` — Built React workbench bundle served by `poseidon ui`

## Development Setup

### Python Core & CLI
```bash
uv sync --extra dev
uv run pytest -q
uv run ruff check --ignore E501 src tests
```

### Desktop App & Unified Web UI
```bash
cd desktop
npm install
npm run build
npm test
```

If you modify the React UI in `desktop/src/`, sync the production bundle to `src/poseidon/web/static/webapp/` before committing so `poseidon ui` stays in parity with `Poseidon.exe`:

```powershell
# From repository root (PowerShell)
cd desktop; npm run build; cd ..
Remove-Item -Recurse -Force src\poseidon\web\static\webapp -ErrorAction SilentlyContinue
Copy-Item -Recurse -Force desktop\dist src\poseidon\web\static\webapp
```

To run Rust sidecar tests or build the Windows `.exe`:
```powershell
cd desktop/src-tauri
cargo test
cd ..
npx tauri build
```

## Pull Request Guidelines

- Keep changes focused, modular, and well-tested.
- Never commit `.env`, `.poseidon/`, API keys, or personal paths in code or screenshots.
- Ensure `pytest`, `ruff`, `npm run build`, `npm test`, and `cargo test` all pass before opening a PR.
