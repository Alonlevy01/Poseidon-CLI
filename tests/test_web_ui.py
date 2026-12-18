"""Unit and API tests for Phase D: Poseidon Web UI (Starlette + WebSockets + /commands)."""

from pathlib import Path

from starlette.testclient import TestClient

from poseidon.config import Settings
from poseidon.web.server import create_web_app


def test_web_ui_serves_html_state_and_enforces_workspace_security(tmp_path: Path) -> None:
    (tmp_path / "ledger.py").write_text("print('ok')\n", encoding="utf-8")
    (tmp_path / ".env").write_text("OPENROUTER_API_KEY=secret\n", encoding="utf-8")

    app = create_web_app(workspace=tmp_path, settings=Settings())
    client = TestClient(app)

    # 1. Serves Abyssal Ocean Web UI with custom trident symbol and /ws endpoint
    home = client.get("/")
    assert home.status_code == 200
    assert "POSEIDON" in home.text
    assert "poseidon-trident" in home.text
    assert "/ws" in home.text

    # 2. State endpoint lists clean files, slash commands, and excludes .env
    st = client.get("/api/state")
    assert st.status_code == 200
    payload = st.json()
    assert payload["files"] == ["ledger.py"]
    assert payload["plan_mode"] is False
    assert payload["mode"] == "agent"
    assert len(payload["slash_commands"]) >= 20

    # 3. File viewer allows workspace file and blocks secrets & path traversal
    ok_file = client.get("/api/file", params={"path": "ledger.py"})
    assert ok_file.status_code == 200
    assert "print('ok')" in ok_file.json()["content"]

    assert client.get("/api/file", params={"path": ".env"}).status_code == 403
    assert client.get("/api/file", params={"path": "../outside.py"}).status_code == 403

    # 4. Tools endpoint lists active built-in tools
    tools_resp = client.get("/api/tools")
    assert tools_resp.status_code == 200
    tool_names = {t["name"] for t in tools_resp.json()["tools"]}
    assert "read_file" in tool_names
    assert "apply_diff" in tool_names

    # 5. Settings, compact, undo, and WebSocket handshake work cleanly
    updated = client.post(
        "/api/settings",
        json={"plan_mode": True, "auto_approve": True, "max_calls": 12, "mode": "diff"},
    )
    assert updated.status_code == 200
    assert updated.json()["plan_mode"] is True
    assert updated.json()["max_calls"] == 12
    assert updated.json()["mode"] == "diff"

    compacted = client.post("/api/compact")
    assert compacted.status_code == 200
    assert compacted.json()["stats"]["masked_count"] == 0

    undone = client.post("/api/undo")
    assert undone.status_code == 200
    assert undone.json()["undone"] is False


def test_web_ui_slash_commands_have_full_terminal_parity(tmp_path: Path) -> None:
    (tmp_path / "analytics.py").write_text(
        "def compute_total(items):\n    return sum(items)\n",
        encoding="utf-8",
    )
    app = create_web_app(workspace=tmp_path, settings=Settings())
    client = TestClient(app)

    # /help, /init, /memory, /plan, /tools, /files, /grep, /limit, /timeout, /auto, /mode
    help_res = client.post("/api/command", json={"command": "/help"}).json()
    assert help_res["ok"] is True
    assert len(help_res["rows"]) >= 20

    init_res = client.post("/api/command", json={"command": "/init"}).json()
    assert init_res["ok"] is True
    assert (tmp_path / "POSEIDON.md").exists()

    mem_res = client.post("/api/command", json={"command": "/memory"}).json()
    assert "POSEIDON.md" in mem_res["title"]

    plan_res = client.post("/api/command", json={"command": "/plan"}).json()
    assert plan_res["state"]["plan_mode"] is True

    tools_plan = client.post("/api/command", json={"command": "/tools"}).json()
    plan_tool_names = {r[0] for r in tools_plan["rows"]}
    assert "apply_diff" not in plan_tool_names  # physically removed in Plan Mode!

    grep_res = client.post("/api/command", json={"command": "/grep compute_total"}).json()
    assert grep_res["ok"] is True
    assert len(grep_res["hits"]) == 1
    assert grep_res["hits"][0]["path"] == "analytics.py"

    limit_res = client.post("/api/command", json={"command": "/limit 11"}).json()
    assert limit_res["state"]["max_calls"] == 11
    timeout_res = client.post("/api/command", json={"command": "/timeout 25"}).json()
    assert timeout_res["state"]["test_timeout"] == 25
    auto_res = client.post("/api/command", json={"command": "/auto on"}).json()
    assert auto_res["state"]["auto_approve"] is True
    mode_res = client.post("/api/command", json={"command": "/mode whole"}).json()
    assert mode_res["state"]["mode"] == "whole"

    # /save, /sessions, /clear, /resume via WebSocket!
    with client.websocket_connect("/ws") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "connected"

        ws.send_json({"type": "prompt", "prompt": "/save demo-web"})
        saved_ev = ws.receive_json()
        assert saved_ev["type"] == "command_result"
        assert saved_ev["result"]["ok"] is True

        ws.send_json({"type": "prompt", "prompt": "/sessions"})
        sess_ev = ws.receive_json()
        assert any(r[0] == "demo-web" for r in sess_ev["result"]["rows"])

        ws.send_json({"type": "prompt", "prompt": "/clear"})
        clear_ev = ws.receive_json()
        assert clear_ev["result"]["clear_stream"] is True

        ws.send_json({"type": "prompt", "prompt": "/resume demo-web"})
        resumed_ev = ws.receive_json()
        assert resumed_ev["result"]["ok"] is True
        assert resumed_ev["result"]["state"]["session_id"] == "demo-web"


def test_web_ui_shutdown_endpoint_and_exit_command_trigger_clean_stop(tmp_path: Path) -> None:
    import threading

    stopped = threading.Event()
    app = create_web_app(
        workspace=tmp_path,
        settings=Settings(),
        on_shutdown=stopped.set,
    )
    client = TestClient(app)

    res = client.post("/api/command", json={"command": "/exit"})
    assert res.status_code == 200
    assert res.json()["shutdown"] is True
    assert stopped.wait(timeout=1.5) is True

    stopped2 = threading.Event()
    app2 = create_web_app(
        workspace=tmp_path,
        settings=Settings(),
        on_shutdown=stopped2.set,
    )
    client2 = TestClient(app2)
    res2 = client2.post("/api/shutdown")
    assert res2.status_code == 200
    assert res2.json()["ok"] is True
    assert stopped2.wait(timeout=1.5) is True


def test_web_ui_resumes_terminal_session_on_connect(tmp_path: Path) -> None:
    from poseidon.context.sessions import SessionStore

    store = SessionStore(tmp_path)
    store.save(
        session_id="cli-handoff",
        model="nvidia/nemotron-3.5-super-vl:free",
        messages=[
            {"role": "system", "content": "sys"},
            {"role": "user", "content": "Hello from terminal"},
            {"role": "assistant", "content": "Hi from Poseidon!"},
        ],
        plan_mode=True,
    )

    app = create_web_app(
        workspace=tmp_path,
        settings=Settings(),
        resume_session_id="cli-handoff",
    )
    client = TestClient(app)
    with client.websocket_connect("/ws") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "connected"
        assert hello["state"]["session_id"] == "cli-handoff"
        assert hello["state"]["plan_mode"] is True
        assert len(hello["messages"]) == 2
        assert hello["messages"][0]["content"] == "Hello from terminal"

    # Deleting the saved session removes the JSONL file and updates state
    del_resp = client.post("/api/sessions/delete", json={"session_id": "cli-handoff"})
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True
    assert del_resp.json()["cleared_active"] is True
    assert del_resp.json()["state"]["sessions"] == []

    # Deleting again returns 404
    missing_resp = client.post("/api/sessions/delete", json={"session_id": "cli-handoff"})
    assert missing_resp.status_code == 404


def test_web_ui_desktop_endpoints_reviewer_call_graph_workspace_and_cors(
    tmp_path: Path,
) -> None:
    ws_a = tmp_path / "ws_a"
    ws_b = tmp_path / "ws_b"
    ws_a.mkdir()
    ws_b.mkdir()
    (ws_a / "helper.py").write_text(
        "def compute_score(x):\n    return x + 1\n",
        encoding="utf-8",
    )
    (ws_a / "app.py").write_text(
        "from helper import compute_score\n\ndef main():\n    return compute_score(41)\n",
        encoding="utf-8",
    )
    (ws_b / "other.py").write_text("VALUE = 99\n", encoding="utf-8")

    app = create_web_app(workspace=ws_a, settings=Settings())
    client = TestClient(app)

    # 1. Opt-in reviewer & thinking effort + higher max_calls via /api/settings and slash commands
    assert client.get("/api/state").json()["enable_reviewer"] is False
    assert client.get("/api/state").json()["reasoning_effort"] == "off"
    assert client.get("/api/state").json()["max_calls"] == 50
    assert client.get("/api/state").json()["context_limit_tokens"] >= 32000
    upd = client.post(
        "/api/settings",
        json={"enable_reviewer": True, "reasoning_effort": "high", "max_calls": 100},
    )
    assert upd.status_code == 200
    assert upd.json()["enable_reviewer"] is True
    assert upd.json()["reasoning_effort"] == "high"
    assert upd.json()["max_calls"] == 100
    cancel_resp = client.post("/api/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["ok"] is True

    # Remote HTTP MCP server config persists cleanly to .poseidon/mcp.json
    mcp_add = client.post(
        "/api/mcp/add",
        json={
            "name": "blender",
            "transport": "http",
            "url": "http://127.0.0.1:9876/mcp",
        },
    )
    assert mcp_add.status_code == 200
    from poseidon.mcp.client import load_mcp_config

    _, loaded_mcp = load_mcp_config(ws_a)
    assert "blender" in loaded_mcp
    assert loaded_mcp["blender"].url == "http://127.0.0.1:9876/mcp"
    assert loaded_mcp["blender"].transport == "http"

    # /graph slash command & Pure Chat Mode (/mode chat hides workspace files)
    graph_cmd = client.post("/api/command", json={"command": "/graph compute_score"}).json()
    assert graph_cmd["ok"] is True
    assert "compute_score" in graph_cmd["code"]

    chat_mode = client.post("/api/command", json={"command": "/mode chat"}).json()
    assert chat_mode["ok"] is True
    assert chat_mode["state"]["mode"] == "chat"
    assert chat_mode["state"]["files"] == []
    assert chat_mode["state"]["memory_sources"] == []

    # Switch back to agent mode so subsequent workspace assertions see files
    client.post("/api/command", json={"command": "/mode agent"})
    rev_off = client.post("/api/command", json={"command": "/reviewer off"}).json()
    assert rev_off["ok"] is True
    assert rev_off["state"]["enable_reviewer"] is False
    think_low = client.post("/api/command", json={"command": "/thinking low"}).json()
    assert think_low["ok"] is True
    assert think_low["state"]["reasoning_effort"] == "low"

    # 2. Deterministic call-graph API (overview, path, and symbol)
    cg_all = client.get("/api/call-graph")
    assert cg_all.status_code == 200
    assert cg_all.json()["files_scanned"] == 2
    assert "app.py" in cg_all.json()["imports"]

    cg_sym = client.get("/api/call-graph", params={"symbol": "compute_score"})
    assert cg_sym.status_code == 200
    assert len(cg_sym.json()["definitions"]) == 1
    assert len(cg_sym.json()["callers"]) == 1
    assert cg_sym.json()["callers"][0]["caller_path"] == "app.py"

    cg_file = client.get("/api/call-graph", params={"path": "app.py"})
    assert cg_file.status_code == 200
    assert cg_file.json()["imports"] == ["helper.py"]

    # 3. Git-diff endpoint handles non-git workspace gracefully
    diff_resp = client.get("/api/git-diff")
    assert diff_resp.status_code == 200
    assert diff_resp.json()["available"] is False

    # 4. Workspace switching validates paths and reloads workspace files
    bad_ws = client.post("/api/workspace", json={"path": str(tmp_path / "missing")})
    assert bad_ws.status_code == 400
    ok_ws = client.post("/api/workspace", json={"path": str(ws_b)})
    assert ok_ws.status_code == 200
    assert ok_ws.json()["state"]["files"] == ["other.py"]

    # 5. CORS allows local Tauri origins and blocks external origins
    tauri_preflight = client.options(
        "/api/state",
        headers={
            "Origin": "http://tauri.localhost",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert tauri_preflight.headers.get("access-control-allow-origin") == "http://tauri.localhost"

    evil_preflight = client.options(
        "/api/state",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in evil_preflight.headers


def test_web_ui_streams_tokens_and_runs_reviewer_over_websocket(
    tmp_path: Path, monkeypatch
) -> None:
    from poseidon.llm.openrouter import ChatResponse, TokenUsage

    (tmp_path / "calc.py").write_text("def add(a, b):\n    return a + b\n", encoding="utf-8")

    class _StreamingFakeClient:
        def __init__(self, *_args, **_kwargs) -> None:
            self._calls = 0

        def __enter__(self):
            return self

        def __exit__(self, *_args) -> None:
            pass

        def validate_tool_model(self, _model_id: str) -> dict[str, object]:
            return {"id": "fake", "local": True}

        def chat_completion(
            self,
            *,
            model: str,
            messages: list[dict[str, object]],
            temperature: float = 0.2,
            tools=None,
            tool_choice=None,
            on_token=None,
            on_thinking=None,
            reasoning_effort=None,
        ) -> ChatResponse:
            self._calls += 1
            if self._calls == 1:
                if on_thinking is not None:
                    on_thinking("Planning reply...")
                if on_token is not None:
                    on_token("Hello ")
                    on_token("Poseidon!")
                return ChatResponse(
                    model=model,
                    content="Hello Poseidon!",
                    tool_calls=[],
                    usage=TokenUsage(prompt_tokens=10, completion_tokens=5, total_tokens=15),
                    elapsed_seconds=0.05,
                    finish_reason="stop",
                )
            return ChatResponse(
                model=model,
                content='{"approved": true, "severity": "none", "issues": [], "summary": "ok"}',
                tool_calls=[],
                usage=TokenUsage(total_tokens=5),
                elapsed_seconds=0.01,
                finish_reason="stop",
            )

    import poseidon.web.server as srv

    monkeypatch.setattr(srv, "OpenRouterClient", _StreamingFakeClient)

    app = create_web_app(workspace=tmp_path, settings=Settings(), model="lmstudio:qwen4-35b-a3b")
    client = TestClient(app)

    events: list[dict[str, object]] = []
    with client.websocket_connect("/ws") as ws:
        events.append(ws.receive_json())  # connected
        ws.send_json({"type": "prompt", "prompt": "Say hello"})
        for _ in range(10):
            ev = ws.receive_json()
            events.append(ev)
            if ev.get("type") in {"run_complete", "error"}:
                break

    thinking_deltas = [e["delta"] for e in events if e.get("type") == "thinking"]
    assert thinking_deltas == ["Planning reply..."]
    token_deltas = [e["delta"] for e in events if e.get("type") == "token"]
    assert token_deltas == ["Hello ", "Poseidon!"]
    done = [e for e in events if e.get("type") == "run_complete"]
    assert len(done) == 1
    assert done[0]["result"]["final_response"] == "Hello Poseidon!"




