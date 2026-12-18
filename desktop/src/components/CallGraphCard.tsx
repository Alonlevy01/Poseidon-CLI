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
    <div className="rounded-lg border border-white/[0.08] bg-[#0D0D10] p-3 text-xs">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-medium text-zinc-200">
          <GitFork className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-mono">{focus}</span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500">
          {graph.files_scanned} files · {graph.elapsed_ms}ms · {graph.edge_count} edges
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-md border border-white/[0.06] bg-[#09090B] p-2.5">
        {/* Callers / Imported By */}
        <div className="space-y-1">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            {Array.isArray(graph.imported_by) ? "Imported By" : "Callers"}
          </div>
          {uniqueIncoming.length ? (
            uniqueIncoming.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => item.endsWith(".py") && onSelectFile?.(item)}
                className="flex w-full items-center gap-1.5 truncate rounded border border-white/[0.07] bg-[#131317] px-2 py-1 text-left font-mono text-[11px] text-zinc-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span className="truncate">{item}</span>
              </button>
            ))
          ) : (
            <div className="text-[11px] text-zinc-600">None</div>
          )}
        </div>

        {/* Center Target Node */}
        <div className="flex flex-col items-center px-1.5">
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 font-mono text-[11px] font-medium text-amber-200">
            {focus.split("/").pop()}
          </div>
          <div className="mt-1 font-mono text-[10px] text-zinc-500">
            {graph.definitions?.length
              ? `${graph.definitions.length} def`
              : graph.functions?.length
                ? `${graph.functions.length} sym`
                : "AST"}
          </div>
        </div>

        {/* Imports / Callees */}
        <div className="space-y-1">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            {Array.isArray(graph.imports) ? "Imports" : "Callees"}
          </div>
          {uniqueOutgoing.length ? (
            uniqueOutgoing.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => item.endsWith(".py") && onSelectFile?.(item)}
                className="flex w-full items-center gap-1.5 truncate rounded border border-white/[0.07] bg-[#131317] px-2 py-1 text-left font-mono text-[11px] text-zinc-300 transition hover:border-white/[0.18]"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span className="truncate">{item}</span>
              </button>
            ))
          ) : (
            <div className="text-[11px] text-zinc-600">None</div>
          )}
        </div>
      </div>

      {graph.summary && (
        <pre className="mt-2 max-h-32 overflow-auto rounded border border-white/[0.05] bg-[#070709] p-2 font-mono text-[10.5px] leading-relaxed text-zinc-400">
          {graph.summary}
        </pre>
      )}
    </div>
  );
}
