import { GitFork } from "lucide-react";
import type { CallGraphPayload } from "../types/poseidon";

interface CallGraphCardProps {
  graph: CallGraphPayload;
  focusLabel?: string;
  onSelectFile?: (path: string) => void;
}

/**
 * Interactive zero-LLM AST dependency & call-graph visualization card.
 */
export function CallGraphCard({ graph, focusLabel, onSelectFile }: CallGraphCardProps) {
  const focus = focusLabel || graph.path || graph.query || "Workspace";

  const incoming = Array.isArray(graph.imported_by)
    ? graph.imported_by.slice(0, 5)
    : (graph.callers || []).slice(0, 5).map((c) => c.caller_path);

  const outgoing = Array.isArray(graph.imports)
    ? graph.imports.slice(0, 5)
    : (graph.callees || []).slice(0, 5).map((c) => `${c.callee_name}()`);

  const uniqueIncoming = Array.from(new Set(incoming));
  const uniqueOutgoing = Array.from(new Set(outgoing));

  return (
    <div className="rounded-lg border border-sky-400/[0.18] bg-[#0B172E] p-3 text-xs">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-medium text-sky-100">
          <GitFork className="h-3.5 w-3.5 text-sky-400" />
          <span className="font-mono">{focus}</span>
        </div>
        <span className="font-mono text-[10px] text-sky-300/70">
          {graph.files_scanned} files · {graph.elapsed_ms}ms · {graph.edge_count} edges
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-md border border-sky-400/[0.14] bg-[#060E1F] p-2.5">
        {/* Callers / Imported By */}
        <div className="space-y-1">
          <div className="text-[10px] font-medium uppercase tracking-wider text-sky-300/65">
            {Array.isArray(graph.imported_by) ? "Imported By" : "Callers"}
          </div>
          {uniqueIncoming.length ? (
            uniqueIncoming.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => item.endsWith(".py") && onSelectFile?.(item)}
                className="flex w-full items-center gap-1.5 truncate rounded border border-sky-400/[0.15] bg-[#0E1E3B] px-2 py-1 text-left font-mono text-[11px] text-sky-100 transition hover:border-sky-400/50 hover:bg-[#142A52]"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span className="truncate">{item}</span>
              </button>
            ))
          ) : (
            <div className="text-[11px] text-slate-500">None</div>
          )}
        </div>

        {/* Center Target Node */}
        <div className="flex flex-col items-center px-1.5">
          <div className="rounded-md border border-sky-400/45 bg-gradient-to-b from-sky-500/25 to-blue-600/20 px-2.5 py-1.5 font-mono text-[11px] font-medium text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.18)]">
            {focus.split("/").pop()}
          </div>
          <div className="mt-1 font-mono text-[10px] text-sky-300/70">
            {graph.definitions?.length
              ? `${graph.definitions.length} def`
              : graph.functions?.length
                ? `${graph.functions.length} sym`
                : "AST"}
          </div>
        </div>

        {/* Imports / Callees */}
        <div className="space-y-1">
          <div className="text-[10px] font-medium uppercase tracking-wider text-sky-300/65">
            {Array.isArray(graph.imports) ? "Imports" : "Callees"}
          </div>
          {uniqueOutgoing.length ? (
            uniqueOutgoing.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => item.endsWith(".py") && onSelectFile?.(item)}
                className="flex w-full items-center gap-1.5 truncate rounded border border-sky-400/[0.15] bg-[#0E1E3B] px-2 py-1 text-left font-mono text-[11px] text-sky-100 transition hover:border-sky-400/45 hover:bg-[#142A52]"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span className="truncate">{item}</span>
              </button>
            ))
          ) : (
            <div className="text-[11px] text-slate-500">None</div>
          )}
        </div>
      </div>

      {graph.summary && (
        <pre className="mt-2 max-h-32 overflow-auto rounded border border-sky-400/[0.12] bg-[#050B18] p-2 font-mono text-[10.5px] leading-relaxed text-slate-300">
          {graph.summary}
        </pre>
      )}
    </div>
  );
}
