<p align="center">
  <img src="desktop/src-tauri/icons/icon.png" alt="Poseidon Icon" width="112" />
</p>

<h1 align="center">POSEIDON</h1>

<p align="center">
  <strong>One AI coding engine — three native surfaces: Windows Desktop App, Web Workbench, and Terminal CLI.</strong>
</p>

<p align="center">
  <a href="https://github.com/Alonlevy01/Poseidon-CLI/actions/workflows/ci.yml">
    <img src="https://github.com/Alonlevy01/Poseidon-CLI/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <a href="https://github.com/Alonlevy01/Poseidon-CLI/releases/latest">
    <img src="https://img.shields.io/github/v/release/Alonlevy01/Poseidon-CLI?style=flat-square&color=0EA5E9&label=Release" alt="Latest Release" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-38BDF8?style=flat-square" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Python-3.12%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.12+" />
  <img src="https://img.shields.io/badge/Desktop-Tauri%20v2%20%2B%20React%2019-22D3EE?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2 + React 19" />
  <img src="https://img.shields.io/badge/Local%20AI-MyQwenEngine%20%C2%B7%20Ollama%20%C2%B7%20LM%20Studio-10B981?style=flat-square" alt="Local AI" />
  <img src="https://img.shields.io/badge/MCP-stdio%20%C2%B7%20HTTP%20%C2%B7%20SSE-F59E0B?style=flat-square" alt="MCP stdio HTTP SSE" />
</p>

<p align="center">
  Built for precision hard-surface coding workflows with <strong>zero overhead on local inference engines</strong> (such as <code>MyQwenEngine</code> Qwen4-35B-A3B), native thinking-effort streaming, hybrid BM25 + dense RRF search, deterministic zero-LLM AST call graphs, opt-in post-edit code review, atomic unified diffs, and disposable <code>--network none</code> Docker test sandboxing.
</p>

<p align="center">
  <a href="https://github.com/Alonlevy01/Poseidon-CLI/releases/latest/download/Poseidon_0.1.0_x64-setup.exe">
    <img src="https://img.shields.io/badge/Download%20for%20Windows-Poseidon%20v0.1.0%20(.exe)-0284C7?style=for-the-badge&logo=windows&logoColor=white" alt="Download Poseidon for Windows" />
  </a>
  &nbsp;
  <a href="https://github.com/Alonlevy01/Poseidon-CLI/releases">
    <img src="https://img.shields.io/badge/View%20Releases-Changelog%20%26%20SHA--256-0F172A?style=for-the-badge&logo=github&logoColor=white" alt="View Releases" />
  </a>
</p>

<p align="center">
  <img src="docs/assets/poseidon-desktop.png" alt="Poseidon Desktop and Web Workbench showing file tree, AST Call Graph inspector, Agent/Chat switch, Thinking Effort selector, and Ocean Context Gauge" width="960" />
</p>

---

## Three Surfaces, One Engine

| Surface | Launch | Highlights |
| --- | --- | --- |
| **Native Windows Desktop** | `Poseidon.exe` (`desktop/`) | Standalone Tauri v2 + WebView2 `.exe` (~2.8 MiB NSIS installer), frameless native titlebar, auto-managed hidden `127.0.0.1` Python sidecar with Windows Job Object cleanup, native folder picker + last-workspace launcher |
| **Web Workbench** | `poseidon ui` (`:2701`) | Serves the **exact same React + TypeScript + Tailwind v4 workbench** as Desktop — live token & thinking streaming, Ocean Context Gauge popover, `Agent ↔ Chat` switch, `@file` & `/` pickers, `Ctrl+K` palette, side-by-side / unified diff approval, and interactive AST Call Graph |
| **Terminal CLI** | `poseidon` | Fast interactive Rich REPL, headless pipe/CI mode (`-p`, `--json`), full slash-command parity (`/thinking`, `/reviewer`, `/graph`, `/mode chat`, `/mcp add --url`, `/goal`, `/ui`) |

---

## Architecture

```mermaid
flowchart LR
    subgraph SURFACES["Unified Surfaces (100% Feature Parity)"]
        DESK["Windows Desktop (Tauri v2)<br/>WebView2 · Frameless · Job Object Sidecar"]
        WEB["Web Workbench (:2701)<br/>React 19 + Tailwind v4 · Starlette + WS"]
        CLI["Terminal CLI<br/>poseidon · -p · --json · /ui"]
    end

    subgraph CORE["Poseidon Core Engine"]
        AGENT["Agent Loop · Pure Chat Mode · /goal<br/>Thinking Effort · Cancel Event · Checkpoints<br/>SharedCallBudget · Opt-In JSON Reviewer"]
        GUARD["WorkspaceGuard<br/>Path Containment · Secret Exclusion"]
        PRE["Atomic Unified Diff +<br/>AST / Ruff F821 Preflight"]
    end

    subgraph TOOLS["Extensible Tool Registry"]
        FS["list / read / read_lines / ripgrep<br/>apply_diff · create_file · get_symbols"]
        IDX["Hybrid BM25 + Dense RRF Search<br/>Zero-LLM Python AST Call Graph"]
        EXT["git_status / git_diff<br/>web_search (News/Web/Tavily/Brave) · fetch_url<br/>Plugins (.poseidon/plugins)<br/>MCP (stdio · Streamable HTTP · SSE)"]
    end

    subgraph RUNTIME["Providers & Isolated Execution"]
        LLM["Multi-Provider Router<br/>MyQwenEngine · Ollama · LM Studio<br/>OpenRouter · Claude · Gemini · OpenAI"]
        SANDBOX["Disposable Docker Sandbox<br/>--network none · zero secrets<br/>cap_drop=ALL · JUnit XML"]
        TRACE["Respan Observability<br/>Workflow & Tool Spans"]
    end

    DESK --> WEB
    WEB --> AGENT
    CLI --> AGENT
    AGENT --> GUARD
    AGENT --> PRE
    AGENT --> FS
    AGENT --> IDX
    AGENT --> EXT
    FS --> SANDBOX
    AGENT --> LLM
    AGENT --> TRACE
```

---

## Key Capabilities

- **Zero-Overhead Native Desktop Shell (`desktop/`):**
  - Tauri v2 + native Windows Edge WebView2 (no bundled Chromium) with a deep-ocean Poseidon blue (`#060D1A`) UI inspired by OpenCode, Warp, and Linear.
  - Spawns `python -m poseidon.web --keep-alive` strictly on `127.0.0.1` (`CREATE_NO_WINDOW`) inside a Windows Job Object (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`) — zero background polling against local LLM servers and guaranteed clean exit.
  - Opens to a clean **Workspace Launcher** on first run (and restores your last opened project on subsequent launches) — never exposing its own source repo by default.
- **Agent Mode & Pure Chat Mode (`Agent ↔ Chat` Switch):**
  - Flip instantly between **Agent Mode** (full workspace tools) and **Pure Chat Mode** (`mode == "chat"` — physically removes all workspace/file/git/test tools and hides files for clean general Q&A and live web research).
- **Native Thinking Effort & Live Thought Streaming:**
  - Control reasoning depth directly from the prompt composer (`Off` / `Low` / `Med` / `High` / `XHigh`) or `/thinking <level>`.
  - Streams live collapsible **Thought process** blocks natively from **`MyQwenEngine`** (`reasoning_effort` + `delta.reasoning_content`) and maps cleanly to OpenAI, Gemini, OpenRouter, and Anthropic extended thinking.
- **Ocean Context Depth Gauge & Smart Compaction:**
  - Poseidon-themed animated liquid ocean orb in the composer displays live context window depth (`%`), opens a segmented usage breakdown (**System & Memory**, **Conversation**, **Tool Outputs**, **Saved by Compact**), and offers one-click **Compact Context** (`/compact`).
  - Automatic observation masking (`POSEIDON_AUTO_COMPACT_TOKENS`, default `32K`) preserves KV prefix caches between compactions, paired with a universal `20 KB` tool output cap and pre-edit checkpoints (`/undo`).
- **Code Intelligence & Opt-In Review:**
  - **Hybrid BM25 + Dense RRF Search (`hybrid_search`)** combining code-aware identifier tokenization with local FastEmbed ONNX vectors.
  - **Deterministic AST Call Graph (`call_graph` / `/graph`)** for instant zero-LLM caller, callee, and module import inspection (interactive visual node card in Desktop/WebApp).
  - **Opt-In Post-Edit Code Reviewer (`/reviewer`)** auditing modified files and call-graph dependents under a thread-safe `SharedCallBudget`.
  - **Parallel Read-Only Tools** + **Tree-sitter `get_symbols`** across Python, JS/TS, Go, Rust, Java, and C/C++.
- **Live Open-Web Search & Multi-Transport MCP:**
  - `web_search` works out of the box with zero API keys via **Bing News RSS** (unwrapped direct URLs), **Google News RSS**, **DuckDuckGo Instant Answers**, **Wikipedia**, **StackOverflow**, **GitHub**, and **PyPI** — and upgrades automatically to full-web search when `TAVILY_API_KEY` or `BRAVE_API_KEY` is configured.
  - **MCP Client (`src/poseidon/mcp/client.py`)** supports local **`stdio`** subprocess servers as well as remote **Streamable `HTTP`** and **`SSE`** MCP URLs with optional auth headers.
- **50-Call Default Budget + Live Stop/Abort:**
  - Defaults to `50` model calls per turn (configurable `1–200`), with duplicate web-call loop protection and an instant **Stop** button (`POST /api/cancel`) for both regular agent runs and `/goal` loops.

---

## Quickstart

### 1. Python Core & CLI Setup
```bash
uv sync --extra dev
cp .env.example .env
# Configure OPENROUTER_API_KEY (or direct Claude/Gemini/OpenAI keys) — or run 100% locally with zero API keys!

# Optional: build the isolated --network none Docker test sandbox (used only by /test and run_tests)
docker compose --profile build-only build poseidon-sandbox
```

### 2. Run Terminal CLI or Unified Web Workbench
```bash
# Interactive terminal CLI
uv run poseidon --workspace path/to/project
uv run poseidon --workspace path/to/project --plan       # Read-only Plan Mode
uv run poseidon --workspace path/to/project --continue   # Resume latest JSONL session

# Unified React Web Workbench (http://localhost:2701)
uv run poseidon ui --workspace path/to/project

# 1-second environment & provider diagnostics
uv run poseidon doctor

# Headless pipe / CI mode
git diff | uv run poseidon -p "Review this diff for bugs" --plan
```

### 3. Download or Build the Native Windows Desktop App (`desktop/`)
- **Prebuilt Installer (1-Click):** Download [`Poseidon_0.1.0_x64-setup.exe`](https://github.com/Alonlevy01/Poseidon-CLI/releases/latest/download/Poseidon_0.1.0_x64-setup.exe) (~2.8 MiB) from [GitHub Releases](https://github.com/Alonlevy01/Poseidon-CLI/releases/latest). *(Requires Python 3.12+ with `uv sync` / `pip install -e .` for the local backend.)*
- **Build from Source:** Prerequisites on Windows: **Node.js**, **Rust (`stable-msvc`)**, **Windows 10/11 SDK**, and **Edge WebView2 Runtime** (pre-installed on Windows 11).

```powershell
cd desktop
npm install
npm run build         # TypeScript check + Vite production bundle
npx tauri build       # Produces standalone poseidon-desktop.exe & NSIS installer
```

Output artifacts:
- Standalone executable: `desktop/src-tauri/target/release/poseidon-desktop.exe`
- Windows NSIS installer: `desktop/src-tauri/target/release/bundle/nsis/Poseidon_0.1.0_x64-setup.exe`

*(Optional global Windows CLI shim: `.\scripts\install.ps1`)*

---

## Slash Commands (Shared Across CLI, WebApp & Desktop)

| Command | Purpose |
| --- | --- |
| `/mode <agent\|chat\|diff\|whole>` | Switch execution mode (`chat` = pure conversation with zero folder/file access) |
| `/thinking <off\|low\|medium\|high\|xhigh>` | Control reasoning/thinking effort (MyQwenEngine Qwen4, OpenAI, Gemini, Claude, OpenRouter) |
| `/plan` | Toggle read-only Plan Mode (physically omits `apply_diff` & `create_file`) |
| `/reviewer [on\|off]` | Toggle opt-in post-edit code reviewer with AST call-graph awareness |
| `/goal [--steps N] <objective>` | Autonomous Plan → Execute → Verify loop with completion & anti-stuck gates |
| `/graph [symbol\|file.py]` | Zero-LLM Python AST call-graph & module dependency lookup |
| `/mcp [add\|remove]` · `/tools` | Manage `stdio`, `http`, or `sse` MCP servers (`.poseidon/mcp.json`) & inspect tools |
| `/model [add\|remove\|<id>]` | Switch models mid-chat or manage local / OpenRouter / BYOK models |
| `/limit <1-200>` · `/timeout <sec>` | Set max model calls per turn (default `50`) or Docker test timeout |
| `/ui [port \| status \| stop]` | Launch or stop the Web Workbench from inside the terminal |
| `/doctor` · `/providers` · `/local` · `/key` | Run diagnostics, probe local AI endpoints, and manage OS Keyring API keys |
| `/search <q>` · `/grep <q>` · `/web` | Semantic search, ripgrep lexical search, or toggle web search/fetch tools |
| `/test` · `/undo` · `/checkpoints` | Run isolated Docker `pytest` or roll back pre-edit workspace snapshots |
| `/compact` · `/cost` | Run Observation Masking or view session token & USD telemetry |
| `/cmd [list\|add\|remove]` | Create persistent Global or Workspace custom `/command` templates |
| `/save` · `/resume` · `/sessions` · `/clear` | Persist, browse, resume, or clear JSONL transcripts |
| `/memory` · `/init` · `/settings` · `/exit` | Inspect/scaffold `POSEIDON.md`, view settings, or save & shut down cleanly |

---

## Security & Isolation

- **Workspace Containment (`WorkspaceGuard`):** Blocks absolute paths, `..` traversal, secret files (`.env*`, `*.pem`, `*.key`, `*credentials*`, `id_rsa*`), and skips heavy build/dependency directories (`node_modules`, `.venv`, `target`, `dist`, `.git`) during file walks.
- **Outbound Secret Redaction (`privacy.py`):** Automatically scrubs accidental hardcoded API keys, tokens, PEM private keys, and password assignments from tool outputs before leaving your machine.
- **Disposable Test & Command Sandbox:** Untrusted project code (`run_tests`, `run_sandbox_cmd`) passes `validate_sandbox_command()` and runs inside `poseidon-sandbox:dev` with `--network none`, `cap_drop=["ALL"]`, `no-new-privileges:true`, non-root user, 512 MB RAM / 1 CPU / 64 PIDs limits, and zero secrets injected.
- **OS Keyring Credentials:** Cloud keys are stored in your native OS Keyring (Windows Credential Manager / macOS Keychain / Linux SecretService) with a `0600` fallback file (`~/.poseidon_secrets/keys.json`).
- **SSRF & Localhost CORS Protection:** `fetch_url` blocks loopback, private RFC1918, link-local, and metadata IPs before and after redirects; Starlette CORS restricts cross-origin access strictly to local loopback and Tauri WebView origins.

---

## Development & Verification

```bash
# Backend tests & lint
uv run pytest -q
uv run ruff check src tests

# Frontend typecheck, build & component tests
cd desktop
npm run build
npm test

# Rust Tauri sidecar unit tests
cd src-tauri
cargo test
```
