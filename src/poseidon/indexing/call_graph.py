"""Deterministic Python AST call-graph and module dependency analyzer (zero LLM calls)."""

from __future__ import annotations

import ast
import time
from pathlib import Path

from pydantic import BaseModel, Field

from poseidon.workspace import WorkspaceGuard


class FunctionNode(BaseModel):
    """Defined function or method in a workspace Python file."""

    path: str
    symbol: str
    start_line: int
    end_line: int

    @property
    def qualified_id(self) -> str:
        return f"{self.path}::{self.symbol}"


class CallEdge(BaseModel):
    """Directed call site from a caller function (or module top-level) to a callee name."""

    caller_path: str
    caller_symbol: str
    callee_name: str
    line: int


class CallGraphReport(BaseModel):
    """Structured call-graph and import-dependency report for a workspace."""

    files_scanned: int = 0
    parse_errors: list[str] = Field(default_factory=list)
    functions: list[FunctionNode] = Field(default_factory=list)
    edges: list[CallEdge] = Field(default_factory=list)
    imports: dict[str, list[str]] = Field(default_factory=dict)
    imported_by: dict[str, list[str]] = Field(default_factory=dict)
    elapsed_ms: float = 0.0

    def callers_of(self, symbol_query: str) -> list[CallEdge]:
        """Find all call sites targeting a function/method name or `path::symbol`."""
        q = symbol_query.strip()
        target_name = q.split("::")[-1].split(".")[-1]
        return [
            edge
            for edge in self.edges
            if edge.callee_name == target_name or edge.callee_name.endswith(f".{target_name}")
        ]

    def callees_of(self, symbol_query: str) -> list[CallEdge]:
        """Find all outgoing calls made by a function/method name or `path::symbol`."""
        q = symbol_query.strip()
        if "::" in q:
            target_path, target_sym = q.split("::", 1)
            return [
                e
                for e in self.edges
                if e.caller_path == target_path and e.caller_symbol == target_sym
            ]
        return [
            e
            for e in self.edges
            if e.caller_symbol == q or e.caller_symbol.endswith(f".{q}")
        ]

    def definitions_of(self, symbol_query: str) -> list[FunctionNode]:
        """Locate all definitions matching a function/method name or `path::symbol`."""
        q = symbol_query.strip()
        if "::" in q:
            target_path, target_sym = q.split("::", 1)
            return [
                fn
                for fn in self.functions
                if fn.path == target_path and fn.symbol == target_sym
            ]
        return [
            fn
            for fn in self.functions
            if fn.symbol == q or fn.symbol.endswith(f".{q}")
        ]

    def format_symbol_query(
        self,
        symbol_query: str,
        *,
        direction: str = "both",
        max_items: int = 40,
    ) -> str:
        """Render definitions, callers, and/or callees concisely for the LLM."""
        defs = self.definitions_of(symbol_query)
        lines = [
            f"Call Graph ({self.files_scanned} .py files scanned in {self.elapsed_ms:.1f}ms) "
            f"for {symbol_query!r}:"
        ]
        if defs:
            lines.append("Definitions:")
            for fn in defs[:max_items]:
                lines.append(f"  - {fn.path}:{fn.start_line}-{fn.end_line} ({fn.symbol})")
        else:
            lines.append("Definitions: (none found in workspace .py files)")

        if direction in {"callers", "both"}:
            callers = self.callers_of(symbol_query)
            lines.append(f"Callers ({len(callers)}):")
            if callers:
                for edge in callers[:max_items]:
                    lines.append(
                        f"  - {edge.caller_path}:{edge.line} in {edge.caller_symbol}() -> {edge.callee_name}()"
                    )
            else:
                lines.append("  (no callers found)")

        if direction in {"callees", "both"}:
            callees = self.callees_of(symbol_query)
            lines.append(f"Callees ({len(callees)}):")
            if callees:
                for edge in callees[:max_items]:
                    lines.append(
                        f"  - {edge.caller_path}:{edge.line} {edge.caller_symbol}() -> {edge.callee_name}()"
                    )
            else:
                lines.append("  (no outgoing calls found)")

        return "\n".join(lines)

    def format_file_imports(self, rel_path: str) -> str:
        """Render local module imports and reverse dependents for a file."""
        norm = rel_path.replace("\\", "/").strip()
        outgoing = self.imports.get(norm, [])
        incoming = self.imported_by.get(norm, [])
        lines = [
            f"Dependency Graph ({self.files_scanned} .py files, {self.elapsed_ms:.1f}ms) for {norm}:"
        ]
        lines.append(f"Imports local files ({len(outgoing)}):")
        lines.extend(f"  - {p}" for p in outgoing) if outgoing else lines.append("  (none)")
        lines.append(f"Imported by ({len(incoming)}):")
        lines.extend(f"  - {p}" for p in incoming) if incoming else lines.append("  (none)")
        return "\n".join(lines)


def _call_target_name(node: ast.Call) -> str | None:
    func = node.func
    if isinstance(func, ast.Name):
        return func.id
    if isinstance(func, ast.Attribute):
        if isinstance(func.value, ast.Name):
            if func.value.id in {"self", "cls"}:
                return func.attr
            return f"{func.value.id}.{func.attr}"
        return func.attr
    return None


def _build_module_path_lookup(py_files: list[str]) -> dict[str, str]:
    """Map dotted Python module names and bare stems to relative workspace file paths."""
    lookup: dict[str, str] = {}
    for rel in py_files:
        norm = rel.replace("\\", "/")
        p = Path(norm)
        parts = list(p.with_suffix("").parts)
        if parts and parts[-1] == "__init__":
            parts = parts[:-1]
        if not parts:
            continue
        dotted = ".".join(parts)
        lookup[dotted] = norm
        # Also index suffix after `src.` if workspace uses src/ layout
        if parts[0] == "src" and len(parts) > 1:
            lookup[".".join(parts[1:])] = norm
        # Bare module stem fallback (only when unambiguous)
        stem = parts[-1]
        if stem not in lookup:
            lookup[stem] = norm
    return lookup


def build_workspace_call_graph(workspace: WorkspaceGuard) -> CallGraphReport:
    """Deterministically parse all workspace .py files into a call & import dependency graph."""
    started = time.perf_counter()
    py_files = sorted(
        f.replace("\\", "/") for f in workspace.list_files() if f.lower().endswith(".py")
    )
    mod_lookup = _build_module_path_lookup(py_files)

    functions: list[FunctionNode] = []
    edges: list[CallEdge] = []
    imports_map: dict[str, list[str]] = {}
    imported_by_map: dict[str, set[str]] = {f: set() for f in py_files}
    parse_errors: list[str] = []

    for rel_path in py_files:
        try:
            source = workspace.read_text(rel_path)
            tree = ast.parse(source, filename=rel_path)
        except (OSError, UnicodeDecodeError, SyntaxError) as exc:
            parse_errors.append(f"{rel_path}: {type(exc).__name__}: {exc}")
            continue

        # 1. Collect local imports
        file_imports: set[str] = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    target = mod_lookup.get(alias.name) or mod_lookup.get(alias.name.split(".")[-1])
                    if target and target != rel_path:
                        file_imports.add(target)
            elif isinstance(node, ast.ImportFrom) and node.module:
                target = mod_lookup.get(node.module) or mod_lookup.get(node.module.split(".")[-1])
                if target and target != rel_path:
                    file_imports.add(target)
                for alias in node.names:
                    sub = f"{node.module}.{alias.name}"
                    sub_target = mod_lookup.get(sub)
                    if sub_target and sub_target != rel_path:
                        file_imports.add(sub_target)

        imports_map[rel_path] = sorted(file_imports)
        for dep in file_imports:
            imported_by_map.setdefault(dep, set()).add(rel_path)

        # 2. Walk classes & functions preserving lexical scope for call attribution
        class _ScopeVisitor(ast.NodeVisitor):
            def __init__(self, file_path: str) -> None:
                self.file_path = file_path
                self.scope_stack: list[str] = []

            def _current_caller(self) -> str:
                return ".".join(self.scope_stack) if self.scope_stack else "<module>"

            def visit_ClassDef(self, node: ast.ClassDef) -> None:
                self.scope_stack.append(node.name)
                self.generic_visit(node)
                self.scope_stack.pop()

            def _visit_func(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
                self.scope_stack.append(node.name)
                sym = ".".join(self.scope_stack)
                functions.append(
                    FunctionNode(
                        path=self.file_path,
                        symbol=sym,
                        start_line=node.lineno,
                        end_line=getattr(node, "end_lineno", node.lineno) or node.lineno,
                    )
                )
                self.generic_visit(node)
                self.scope_stack.pop()

            def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
                self._visit_func(node)

            def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
                self._visit_func(node)

            def visit_Call(self, node: ast.Call) -> None:
                callee = _call_target_name(node)
                if callee:
                    edges.append(
                        CallEdge(
                            caller_path=self.file_path,
                            caller_symbol=self._current_caller(),
                            callee_name=callee,
                            line=node.lineno,
                        )
                    )
                self.generic_visit(node)

        _ScopeVisitor(rel_path).visit(tree)

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    return CallGraphReport(
        files_scanned=len(py_files),
        parse_errors=parse_errors,
        functions=functions,
        edges=edges,
        imports=imports_map,
        imported_by={k: sorted(v) for k, v in imported_by_map.items()},
        elapsed_ms=elapsed_ms,
    )
