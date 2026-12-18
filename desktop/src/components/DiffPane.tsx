import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Columns2,
  FileCode2,
  GitCompare,
  GitFork,
  RefreshCw,
  Rows2,
  Search,
  X,
} from "lucide-react";
import type {
  CallGraphPayload,
  DiffApprovalPending,
  GitDiffPayload,
} from "../types/poseidon";
import { parseUnifiedDiff, tokenizeCodeLine } from "../utils/diffParser";
import { CallGraphCard } from "./CallGraphCard";

export type RightPaneTab = "diff" | "preview" | "graph";

interface DiffPaneProps {
  activeTab: RightPaneTab;
  onChangeTab: (tab: RightPaneTab) => void;
  pendingDiff: DiffApprovalPending | null;
  gitDiff: GitDiffPayload | null;
  previewFile: { path: string; lines: number; content: string } | null;
  callGraph: CallGraphPayload | null;
  onRespondDiff: (approvalId: string, approved: boolean) => void;
  onRefreshGitDiff: () => void;
  onInspectCallGraph: (opts: { path?: string; symbol?: string }) => void;
  onSelectFile: (path: string) => void;
  defaultSplitView?: boolean;
  onClose?: () => void;
}

function SyntaxLine({ text }: { text: string | null }) {
  if (text === null) return <span className="text-zinc-800">&nbsp;</span>;
  const tokens = tokenizeCodeLine(text);
  return (
    <>
      {tokens.map((tok, i) => (
        <span key={i} className={tok.cls}>
          {tok.text}
        </span>
      ))}
    </>
  );
}

export function DiffPane({
  activeTab,
  onChangeTab,
  pendingDiff,
  gitDiff,
  previewFile,
  callGraph,
  onRespondDiff,
  onRefreshGitDiff,
  onInspectCallGraph,
  onSelectFile,
  defaultSplitView = true,
  onClose,
}: DiffPaneProps) {
  const [symbolQuery, setSymbolQuery] = useState("");
  const [splitView, setSplitView] = useState(defaultSplitView);

  useEffect(() => {
    setSplitView(defaultSplitView);
  }, [defaultSplitView]);

  useEffect(() => {
    if (pendingDiff) {
      onChangeTab("diff");
    }
  }, [pendingDiff, onChangeTab]);

  const rawDiff = pendingDiff?.diff || gitDiff?.diff || "";
  const parsedFiles = useMemo(() => parseUnifiedDiff(rawDiff), [rawDiff]);

  return (
    <aside className="flex h-full w-[44%] min-w-[380px] max-w-[760px] shrink-0 flex-col border-l border-white/[0.07] bg-[#0D0D10]">
      {/* Clean Tab Header */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] px-2.5 text-xs">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onChangeTab("diff")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
              activeTab === "diff"
                ? "bg-white/[0.08] text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>Diff</span>
            {pendingDiff && (
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeTab("preview")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
              activeTab === "preview"
                ? "bg-white/[0.08] text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>File</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab("graph")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
              activeTab === "graph"
                ? "bg-white/[0.08] text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>Graph</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {activeTab === "diff" && (
            <>
              <button
                type="button"
                onClick={() => setSplitView((v) => !v)}
                title={splitView ? "Switch to Unified view" : "Switch to Side-by-Side view"}
                className="rounded p-1 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
              >
                {splitView ? (
                  <Rows2 className="h-3.5 w-3.5" />
                ) : (
                  <Columns2 className="h-3.5 w-3.5" />
                )}
              </button>
              {!pendingDiff && (
                <button
                  type="button"
                  onClick={onRefreshGitDiff}
                  title="Refresh git diff"
                  className="rounded p-1 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
            </>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Inspector (Ctrl+\)"
              className="rounded p-1 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Pending Diff Approval Action Bar */}
      {pendingDiff && activeTab === "diff" && (
        <div className="flex shrink-0 items-center justify-between border-b border-amber-500/25 bg-amber-500/[0.08] px-3 py-2 text-xs">
          <div className="font-medium text-amber-200">Patch Approval Required</div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRespondDiff(pendingDiff.approval_id, true)}
              className="flex items-center gap-1 rounded-md bg-emerald-500/20 px-2.5 py-1 text-[11.5px] font-medium text-emerald-200 ring-1 ring-emerald-500/35 transition hover:bg-emerald-500/30"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Approve</span>
            </button>
            <button
              type="button"
              onClick={() => onRespondDiff(pendingDiff.approval_id, false)}
              className="flex items-center gap-1 rounded-md bg-rose-500/20 px-2.5 py-1 text-[11.5px] font-medium text-rose-200 ring-1 ring-rose-500/35 transition hover:bg-rose-500/30"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reject</span>
            </button>
          </div>
        </div>
      )}

      {/* Inspector Body */}
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {activeTab === "diff" && (
          <>
            {parsedFiles.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
                <GitCompare className="mb-2 h-6 w-6 text-zinc-700" />
                <div className="font-medium text-zinc-400">No pending diff</div>
                <p className="mt-1 max-w-[240px] text-[11px] text-zinc-500">
                  Live edit approvals and workspace git diffs render here.
                </p>
                <button
                  type="button"
                  onClick={onRefreshGitDiff}
                  className="mt-3 rounded-md border border-white/[0.08] bg-[#131317] px-3 py-1.5 text-[11.5px] text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100"
                >
                  Load git diff
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {parsedFiles.map((file) => (
                  <div
                    key={file.filePath}
                    className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#09090B]"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#131317] px-3 py-1.5 text-xs">
                      <span className="truncate font-mono text-[11.5px] text-zinc-200">
                        {file.filePath}
                      </span>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                        <span className="text-emerald-400">+{file.added}</span>
                        <span className="text-rose-400">-{file.removed}</span>
                      </div>
                    </div>

                    <div className="overflow-x-auto font-mono text-[11.5px] leading-5">
                      {file.rows.map((row, idx) => {
                        if (row.kind === "hunk") {
                          return (
                            <div
                              key={idx}
                              className="border-y border-white/[0.05] bg-[#111116] px-3 py-0.5 text-[10.5px] text-zinc-400"
                            >
                              {row.oldText}
                            </div>
                          );
                        }

                        if (!splitView) {
                          return (
                            <div key={idx}>
                              {row.oldType === "del" && (
                                <div className="flex bg-rose-500/[0.09] px-2 py-0.5">
                                  <span className="w-8 shrink-0 select-none pr-2 text-right text-[10.5px] text-zinc-600">
                                    {row.oldLineNum ?? ""}
                                  </span>
                                  <span className="w-3 shrink-0 select-none text-rose-400">-</span>
                                  <span className="whitespace-pre">
                                    <SyntaxLine text={row.oldText} />
                                  </span>
                                </div>
                              )}
                              {row.newType === "add" && (
                                <div className="flex bg-emerald-500/[0.09] px-2 py-0.5">
                                  <span className="w-8 shrink-0 select-none pr-2 text-right text-[10.5px] text-zinc-600">
                                    {row.newLineNum ?? ""}
                                  </span>
                                  <span className="w-3 shrink-0 select-none text-emerald-400">+</span>
                                  <span className="whitespace-pre">
                                    <SyntaxLine text={row.newText} />
                                  </span>
                                </div>
                              )}
                              {row.kind === "context" && (
                                <div className="flex px-2 py-0.5">
                                  <span className="w-8 shrink-0 select-none pr-2 text-right text-[10.5px] text-zinc-600">
                                    {row.newLineNum ?? ""}
                                  </span>
                                  <span className="w-3 shrink-0 select-none" />
                                  <span className="whitespace-pre">
                                    <SyntaxLine text={row.newText} />
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={idx} className="grid grid-cols-2 divide-x divide-white/[0.05]">
                            <div
                              className={`flex min-w-0 px-2 py-0.5 ${
                                row.oldType === "del"
                                  ? "bg-rose-500/[0.09]"
                                  : row.oldType === "empty"
                                    ? "bg-[#070709]"
                                    : ""
                              }`}
                            >
                              <span className="w-7 shrink-0 select-none pr-2 text-right text-[10px] text-zinc-600">
                                {row.oldLineNum ?? ""}
                              </span>
                              <span className="w-3 shrink-0 select-none text-rose-400">
                                {row.oldType === "del" ? "-" : ""}
                              </span>
                              <span className="min-w-0 whitespace-pre">
                                <SyntaxLine text={row.oldText} />
                              </span>
                            </div>

                            <div
                              className={`flex min-w-0 px-2 py-0.5 ${
                                row.newType === "add"
                                  ? "bg-emerald-500/[0.09]"
                                  : row.newType === "empty"
                                    ? "bg-[#070709]"
                                    : ""
                              }`}
                            >
                              <span className="w-7 shrink-0 select-none pr-2 text-right text-[10px] text-zinc-600">
                                {row.newLineNum ?? ""}
                              </span>
                              <span className="w-3 shrink-0 select-none text-emerald-400">
                                {row.newType === "add" ? "+" : ""}
                              </span>
                              <span className="min-w-0 whitespace-pre">
                                <SyntaxLine text={row.newText} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === "preview" && (
          <>
            {!previewFile ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
                <FileCode2 className="mb-2 h-6 w-6 text-zinc-700" />
                <div>Select a file from the Explorer to inspect it.</div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#09090B]">
                <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#131317] px-3 py-1.5 text-xs">
                  <span className="truncate font-mono text-[11.5px] text-zinc-200">
                    {previewFile.path}
                    <span className="ml-2 text-zinc-500">{previewFile.lines}L</span>
                  </span>
                  {previewFile.path.endsWith(".py") && (
                    <button
                      type="button"
                      onClick={() => {
                        onInspectCallGraph({ path: previewFile.path });
                        onChangeTab("graph");
                      }}
                      className="flex items-center gap-1 rounded border border-white/[0.09] bg-[#09090B] px-2 py-0.5 text-[11px] text-zinc-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
                    >
                      <GitFork className="h-3 w-3 text-cyan-400" />
                      <span>Graph</span>
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto py-2 font-mono text-[11.5px] leading-5">
                  {previewFile.content.split("\n").map((line, i) => (
                    <div key={i} className="flex px-2 hover:bg-white/[0.03]">
                      <span className="w-9 shrink-0 select-none pr-3 text-right text-[10px] text-zinc-600">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre">
                        <SyntaxLine text={line} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === "graph" && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = symbolQuery.trim();
                onInspectCallGraph(
                  q.endsWith(".py") ? { path: q } : q ? { symbol: q } : {}
                );
              }}
              className="flex gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={symbolQuery}
                  onChange={(e) => setSymbolQuery(e.target.value)}
                  placeholder="Symbol or .py path..."
                  className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] py-1.5 pl-8 pr-3 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-white/[0.18] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg border border-white/[0.1] bg-[#131317] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-[#1B1B22]"
              >
                Analyze
              </button>
            </form>

            {callGraph ? (
              <CallGraphCard graph={callGraph} onSelectFile={onSelectFile} />
            ) : (
              <div className="rounded-lg border border-white/[0.06] bg-[#111115] p-5 text-center text-xs text-zinc-500">
                Run a deterministic zero-LLM AST call-graph lookup for any Python symbol or file.
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
