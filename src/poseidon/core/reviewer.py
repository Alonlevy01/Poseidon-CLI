"""Opt-in structured JSON code reviewer with call-graph impact awareness and SharedCallBudget."""

from __future__ import annotations

import json
import re
from typing import Any, Literal

from pydantic import BaseModel, Field

from poseidon.core.budget import BudgetExceededError, SharedCallBudget
from poseidon.indexing.call_graph import build_workspace_call_graph
from poseidon.workspace import WorkspaceGuard

REVIEWER_SYSTEM_PROMPT = """You are an independent, strict code reviewer auditing recent edits made by a coding agent.

Rules:
1. Check for correctness bugs, broken callers/imports, missing edge cases, or unintended regressions.
2. Respond ONLY as a valid JSON object with exact keys:
   {
     "approved": true | false,
     "severity": "none" | "minor" | "major",
     "issues": [{"file": "<rel_path>", "line": <int or null>, "description": "<issue>", "fix": "<concrete fix>"}],
     "summary": "<1-2 sentence verdict>"
   }
Do not add commentary outside the JSON object."""


class ReviewIssue(BaseModel):
    """Single actionable issue identified by the opt-in reviewer."""

    file: str = ""
    line: int | None = None
    description: str
    fix: str = ""


class ReviewReport(BaseModel):
    """Structured JSON verdict returned by the opt-in reviewer."""

    approved: bool
    severity: Literal["none", "minor", "major"] = "none"
    issues: list[ReviewIssue] = Field(default_factory=list)
    summary: str = ""
    skipped_reason: str | None = None
    impacted_dependents: list[str] = Field(default_factory=list)

    def format_for_agent(self) -> str:
        """Render concise, actionable feedback for the coding agent or CLI user."""
        if self.skipped_reason:
            return f"[Reviewer skipped: {self.skipped_reason}]"
        verdict = "APPROVED" if self.approved else f"CHANGES REQUESTED ({self.severity.upper()})"
        lines = [f"[Code Review: {verdict}] {self.summary}"]
        if self.impacted_dependents:
            lines.append(f"Dependent files importing modified modules: {', '.join(self.impacted_dependents)}")
        for idx, issue in enumerate(self.issues, start=1):
            loc = f"{issue.file}:{issue.line}" if issue.line else (issue.file or "general")
            lines.append(f"  {idx}. [{loc}] {issue.description}")
            if issue.fix:
                lines.append(f"     Suggested fix: {issue.fix}")
        return "\n".join(lines)


def _parse_review_json(raw_text: str) -> ReviewReport:
    cleaned = (raw_text or "").strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    else:
        brace = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if brace:
            cleaned = brace.group(0)

    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            sev = str(data.get("severity", "none")).lower()
            if sev not in {"none", "minor", "major"}:
                sev = "minor" if not data.get("approved", True) else "none"
            raw_issues = data.get("issues") or []
            issues: list[ReviewIssue] = []
            if isinstance(raw_issues, list):
                for item in raw_issues:
                    if isinstance(item, dict) and item.get("description"):
                        line_val = item.get("line")
                        issues.append(
                            ReviewIssue(
                                file=str(item.get("file", "")),
                                line=int(line_val) if isinstance(line_val, int) else None,
                                description=str(item["description"]),
                                fix=str(item.get("fix", "")),
                            )
                        )
            return ReviewReport(
                approved=bool(data.get("approved", False)),
                severity=sev,  # type: ignore[arg-type]
                issues=issues,
                summary=str(data.get("summary", "")).strip(),
            )
    except (json.JSONDecodeError, ValueError, TypeError):
        pass

    return ReviewReport(
        approved=False,
        severity="minor",
        issues=[ReviewIssue(description="Reviewer output was not valid JSON.", fix="Re-run review or inspect diff manually.")],
        summary=cleaned[:240] or "Malformed reviewer response.",
    )


def review_workspace_changes(
    *,
    client: Any,
    model: str,
    workspace: WorkspaceGuard,
    modified_files: list[str],
    user_prompt: str,
    shared_budget: SharedCallBudget | None = None,
    max_file_chars: int = 4000,
) -> ReviewReport:
    """Run an independent structured-JSON review over modified files + their AST call-graph dependents."""
    unique_files = list(dict.fromkeys(f.replace("\\", "/") for f in modified_files if f))
    if not unique_files:
        return ReviewReport(
            approved=True,
            severity="none",
            summary="No modified files to review.",
            skipped_reason="no_modified_files",
        )

    if shared_budget is not None:
        try:
            shared_budget.reserve(owner="reviewer", purpose="code_review")
        except BudgetExceededError as exc:
            return ReviewReport(
                approved=True,
                severity="none",
                summary=str(exc),
                skipped_reason="shared_budget_exhausted",
            )

    graph = build_workspace_call_graph(workspace)
    dependents: list[str] = []
    seen_deps: set[str] = set()
    for rel in unique_files:
        for dep in graph.imported_by.get(rel, []):
            if dep not in unique_files and dep not in seen_deps:
                seen_deps.add(dep)
                dependents.append(dep)

    snippets: list[str] = []
    for rel in unique_files[:5]:
        try:
            text = workspace.read_text(rel)
            if len(text) > max_file_chars:
                text = text[:max_file_chars] + "\n... [truncated]"
            snippets.append(f"=== Modified File: {rel} ===\n{text}")
        except OSError:
            snippets.append(f"=== Modified File: {rel} (unreadable) ===")

    review_prompt = (
        f"Original User Request:\n{user_prompt}\n\n"
        f"Modified Files: {unique_files}\n"
        f"Workspace Files Importing Modified Modules (AST call graph): {dependents}\n\n"
        + "\n\n".join(snippets)
    )

    resp = client.chat_completion(
        model=model,
        messages=[
            {"role": "system", "content": REVIEWER_SYSTEM_PROMPT},
            {"role": "user", "content": review_prompt},
        ],
        temperature=0.1,
    )
    report = _parse_review_json(resp.content)
    report.impacted_dependents = dependents
    return report
