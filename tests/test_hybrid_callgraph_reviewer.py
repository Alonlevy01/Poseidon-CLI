"""Comprehensive tests for Hybrid BM25+Dense RRF, AST Call Graph, SharedCallBudget, and Opt-In Reviewer."""

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest

from poseidon.core.agent import PARALLEL_SAFE_TOOLS, run_agent_loop
from poseidon.core.budget import BudgetExceededError, SharedCallBudget
from poseidon.core.reviewer import ReviewReport, _parse_review_json, review_workspace_changes
from poseidon.indexing.call_graph import build_workspace_call_graph
from poseidon.indexing.semantic_index import SemanticCodeIndex, tokenize_code
from poseidon.llm.openrouter import ChatResponse, TokenUsage, ToolCall
from poseidon.tools.builtin import register_core_tools, register_subagent_tool
from poseidon.tools.registry import ToolRegistry, ToolSessionState
from poseidon.workspace import WorkspaceGuard


class _FlatEmbedder:
    """Test double whose dense vectors are nearly identical, letting BM25+RRF prove its value."""

    @property
    def model_name(self) -> str:
        return "test-flat-embedder"

    def embed(self, texts: list[str]) -> list[list[float]]:
        # Every vector points in almost the same direction -> dense ranking alone is flat/uninformative
        return [[1.0, 0.01, 0.01] for _ in texts]


class _FakeLLMClient:
    """Deterministic scripted LLM client for testing agent loops, subagents, and reviewer."""

    def __init__(self, responses: list[ChatResponse]) -> None:
        self._responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    def chat_completion(
        self,
        *,
        model: str,
        messages: list[dict[str, Any]],
        temperature: float = 0.2,
        tools: list[dict[str, Any]] | None = None,
        tool_choice: str | None = None,
    ) -> ChatResponse:
        self.calls.append({"model": model, "messages": list(messages), "tools": tools})
        if not self._responses:
            raise AssertionError("Unexpected extra LLM call in _FakeLLMClient.")
        return self._responses.pop(0)


def _resp(content: str = "", tool_calls: list[ToolCall] | None = None) -> ChatResponse:
    return ChatResponse(
        content=content,
        tool_calls=tool_calls or [],
        model="fake-model",
        finish_reason="tool_calls" if tool_calls else "stop",
        usage=TokenUsage(prompt_tokens=100, completion_tokens=50, total_tokens=150),
        elapsed_seconds=0.05,
    )


# ---------------------------------------------------------------------------
# 1. Hybrid BM25 + Dense RRF Search Tests
# ---------------------------------------------------------------------------
def test_tokenize_code_splits_snake_and_camel_case_and_keeps_full_identifier() -> None:
    toks = tokenize_code("def calculateTotalAmount(kv_cache_spillover_v2):")
    assert "calculatetotalamount" in toks
    assert "calculate" in toks
    assert "total" in toks
    assert "amount" in toks
    assert "kv_cache_spillover_v2" in toks
    assert "spillover" in toks


def test_hybrid_search_rescues_exact_symbol_when_dense_vectors_are_flat(tmp_path: Path) -> None:
    (tmp_path / "memory.py").write_text(
        "def handle_kv_cache_spillover_v2(pages):\n"
        "    '''Evict cold KV blocks to pinned host RAM.'''\n"
        "    return len(pages)\n",
        encoding="utf-8",
    )
    (tmp_path / "billing.py").write_text(
        "def compute_invoice_tax(subtotal):\n"
        "    return subtotal * 0.17\n",
        encoding="utf-8",
    )
    (tmp_path / "test_memory.py").write_text(
        "def test_handle_kv_cache_spillover_v2():\n"
        "    assert True\n",
        encoding="utf-8",
    )

    ws = WorkspaceGuard(tmp_path)
    idx = SemanticCodeIndex(ws, _FlatEmbedder())

    res = idx.hybrid_search("handle_kv_cache_spillover_v2 pinned RAM", top_k=3, exclude_tests=True)
    assert len(res.hits) >= 1
    assert res.hits[0].path == "memory.py"
    assert res.hits[0].bm25_score > 0.0
    assert all(h.path != "test_memory.py" for h in res.hits)
    assert "Hybrid BM25+Dense RRF" in res.format_for_model()


def test_hybrid_search_handles_legacy_cache_without_text_and_empty_query(tmp_path: Path) -> None:
    (tmp_path / "engine.py").write_text(
        "def dispatch_vulkan_wmma(batch_size):\n    return batch_size * 2\n",
        encoding="utf-8",
    )
    ws = WorkspaceGuard(tmp_path)
    idx = SemanticCodeIndex(ws, _FlatEmbedder())
    idx.sync()

    # Simulate a legacy semantic_index.json cache where `text` was missing/empty
    raw_cache = json.loads(idx.cache_path.read_text(encoding="utf-8"))
    for ch in raw_cache["chunks"]:
        ch.pop("text", None)
    idx.cache_path.write_text(json.dumps(raw_cache), encoding="utf-8")

    idx2 = SemanticCodeIndex(ws, _FlatEmbedder())
    res = idx2.hybrid_search("dispatch_vulkan_wmma", top_k=3)
    assert len(res.hits) == 1
    assert res.hits[0].path == "engine.py"
    assert res.hits[0].bm25_score > 0.0

    with pytest.raises(ValueError, match="cannot be empty"):
        idx2.hybrid_search("   ")


def test_hybrid_search_registered_in_core_tools_and_parallel_safe(tmp_path: Path) -> None:
    (tmp_path / "alpha.py").write_text("def alpha_router():\n    return 1\n", encoding="utf-8")
    ws = WorkspaceGuard(tmp_path)
    idx = SemanticCodeIndex(ws, _FlatEmbedder())
    reg = ToolRegistry()
    register_core_tools(registry=reg, workspace=ws, state=ToolSessionState(), semantic_index=idx)

    assert "hybrid_search" in reg.names()
    assert "hybrid_search" in PARALLEL_SAFE_TOOLS
    exec_res = reg.execute("hybrid_search", json.dumps({"query": "alpha_router", "top_k": 3}))
    assert exec_res.ok is True
    assert "alpha.py" in exec_res.output


# ---------------------------------------------------------------------------
# 2. Deterministic Python AST Call-Graph & Dependency Graph Tests
# ---------------------------------------------------------------------------
def test_call_graph_extracts_callers_callees_async_imports_and_skips_syntax_errors(tmp_path: Path) -> None:
    (tmp_path / "ledger.py").write_text(
        "def calculate_total(items):\n"
        "    return sum(items)\n\n"
        "class Ledger:\n"
        "    async def sync_entry(self, items):\n"
        "        return calculate_total(items)\n",
        encoding="utf-8",
    )
    (tmp_path / "analytics.py").write_text(
        "from ledger import calculate_total\n\n"
        "def build_report(items):\n"
        "    total = calculate_total(items)\n"
        "    return format_summary(total)\n\n"
        "def format_summary(val):\n"
        "    return str(val)\n",
        encoding="utf-8",
    )
    (tmp_path / "broken.py").write_text("def oops(:\n    pass\n", encoding="utf-8")

    ws = WorkspaceGuard(tmp_path)
    graph = build_workspace_call_graph(ws)

    assert graph.files_scanned == 3
    assert len(graph.parse_errors) == 1
    assert "broken.py" in graph.parse_errors[0]

    # Definitions
    defs = graph.definitions_of("calculate_total")
    assert len(defs) == 1 and defs[0].path == "ledger.py"

    # Cross-file callers (both analytics.py::build_report and ledger.py::Ledger.sync_entry)
    callers = graph.callers_of("calculate_total")
    caller_pairs = {(c.caller_path, c.caller_symbol) for c in callers}
    assert ("analytics.py", "build_report") in caller_pairs
    assert ("ledger.py", "Ledger.sync_entry") in caller_pairs

    # Callees of build_report
    callees = {c.callee_name for c in graph.callees_of("build_report")}
    assert {"calculate_total", "format_summary"} <= callees

    # Import & reverse dependency graph
    assert "ledger.py" in graph.imports["analytics.py"]
    assert "analytics.py" in graph.imported_by["ledger.py"]


def test_call_graph_tool_execution_and_validation(tmp_path: Path) -> None:
    (tmp_path / "core.py").write_text("def helper():\n    return 42\n", encoding="utf-8")
    (tmp_path / "app.py").write_text(
        "from core import helper\ndef main():\n    return helper()\n",
        encoding="utf-8",
    )
    ws = WorkspaceGuard(tmp_path)
    reg = ToolRegistry()
    register_core_tools(registry=reg, workspace=ws, state=ToolSessionState())

    assert "call_graph" in reg.names()
    assert "call_graph" in PARALLEL_SAFE_TOOLS

    bad = reg.execute("call_graph", "{}")
    assert bad.ok is False

    sym_res = reg.execute("call_graph", json.dumps({"symbol": "helper", "direction": "callers"}))
    assert sym_res.ok is True
    assert "app.py" in sym_res.output

    imp_res = reg.execute("call_graph", json.dumps({"path": "core.py", "direction": "imports"}))
    assert imp_res.ok is True
    assert "app.py" in imp_res.output


# ---------------------------------------------------------------------------
# 3. Thread-Safe SharedCallBudget & Opt-In Reviewer Tests
# ---------------------------------------------------------------------------
def test_shared_call_budget_is_thread_safe_under_heavy_parallel_contention() -> None:
    budget = SharedCallBudget(max_calls=5)

    def _worker(i: int) -> bool:
        try:
            budget.reserve(owner=f"worker_{i}", purpose="stress")
            return True
        except BudgetExceededError:
            return False

    with ThreadPoolExecutor(max_workers=16) as pool:
        outcomes = list(pool.map(_worker, range(24)))

    assert outcomes.count(True) == 5
    assert outcomes.count(False) == 19
    assert budget.used_calls == 5
    assert budget.remaining_calls == 0


def test_delegate_research_shares_parent_budget_and_stops_when_exhausted(tmp_path: Path) -> None:
    (tmp_path / "mod.py").write_text("x = 1\n", encoding="utf-8")
    ws = WorkspaceGuard(tmp_path)
    shared = SharedCallBudget(max_calls=2)

    # Call 1: parent invokes delegate_research; Call 2: subagent answers; Call 3: parent blocked by shared budget!
    fake_client = _FakeLLMClient(
        [
            _resp(
                tool_calls=[
                    ToolCall(
                        id="tc_1",
                        name="delegate_research",
                        arguments=json.dumps({"question": "What is in mod.py?", "max_calls": 3}),
                    )
                ]
            ),
            _resp(content="mod.py defines x = 1."),
        ]
    )

    reg = ToolRegistry()
    state = ToolSessionState()
    register_core_tools(registry=reg, workspace=ws, state=state)
    register_subagent_tool(
        registry=reg,
        workspace=ws,
        client=fake_client,
        model="fake-model",
        shared_budget=shared,
    )

    res = run_agent_loop(
        client=fake_client,
        registry=reg,
        model="fake-model",
        user_prompt="Research mod.py",
        max_calls=5,
        workspace_root=tmp_path,
        tool_state=state,
        shared_budget=shared,
    )
    assert shared.used_calls == 2
    assert shared.remaining_calls == 0
    assert "shared model-call budget" in res.stop_reason


def test_parse_review_json_handles_valid_fenced_and_malformed_outputs() -> None:
    ok = _parse_review_json(
        '```json\n{"approved": true, "severity": "none", "issues": [], "summary": "Looks clean."}\n```'
    )
    assert ok.approved is True
    assert ok.severity == "none"

    bad = _parse_review_json("not json at all")
    assert bad.approved is False
    assert len(bad.issues) == 1


def test_opt_in_reviewer_runs_after_edit_reports_dependents_and_respects_budget(tmp_path: Path) -> None:
    (tmp_path / "calc.py").write_text("def add(a, b):\n    return a - b\n", encoding="utf-8")
    (tmp_path / "consumer.py").write_text(
        "from calc import add\ndef run():\n    return add(2, 3)\n",
        encoding="utf-8",
    )
    ws = WorkspaceGuard(tmp_path)
    shared = SharedCallBudget(max_calls=5)

    # Scripted edit flow: read_file -> create_file (new.py) -> finish -> Reviewer JSON verdict!
    review_json = json.dumps(
        {
            "approved": False,
            "severity": "major",
            "issues": [
                {
                    "file": "calc.py",
                    "line": 2,
                    "description": "add() subtracts instead of adding.",
                    "fix": "Change `return a - b` to `return a + b`.",
                }
            ],
            "summary": "Logic bug found in add().",
        }
    )
    fake_client = _FakeLLMClient(
        [
            _resp(
                tool_calls=[
                    ToolCall(
                        id="tc_create",
                        name="create_file",
                        arguments=json.dumps({"path": "helper.py", "content": "def ping():\n    return 'ok'\n"}),
                    )
                ]
            ),
            _resp(content="Created helper.py."),
            _resp(content=review_json),
        ]
    )

    reg = ToolRegistry()
    state = ToolSessionState()
    register_core_tools(registry=reg, workspace=ws, state=state)

    result = run_agent_loop(
        client=fake_client,
        registry=reg,
        model="fake-model",
        user_prompt="Create helper.py",
        max_calls=5,
        workspace_root=tmp_path,
        tool_state=state,
        shared_budget=shared,
        enable_reviewer=True,
    )
    assert result.modified_files == ["helper.py"]
    assert isinstance(result.review_report, ReviewReport)
    assert result.review_report.approved is False
    assert result.review_report.severity == "major"
    assert "CHANGES REQUESTED" in result.review_report.format_for_agent()
    assert shared.used_calls == 3  # 2 main agent turns + 1 reviewer call

    # Also test direct review_workspace_changes with exhausted budget & call-graph dependents
    exhausted = SharedCallBudget(max_calls=1)
    exhausted.reserve(owner="other", purpose="fill")
    skipped = review_workspace_changes(
        client=fake_client,
        model="fake-model",
        workspace=ws,
        modified_files=["calc.py"],
        user_prompt="Fix calc.py",
        shared_budget=exhausted,
    )
    assert skipped.skipped_reason == "shared_budget_exhausted"

    # Direct review with budget available verifies AST `impacted_dependents` includes consumer.py
    client2 = _FakeLLMClient([_resp(content='{"approved": true, "severity": "none", "issues": [], "summary": "OK"}')])
    rep2 = review_workspace_changes(
        client=client2,
        model="fake-model",
        workspace=ws,
        modified_files=["calc.py"],
        user_prompt="Fix calc.py",
    )
    assert rep2.approved is True
    assert "consumer.py" in rep2.impacted_dependents
