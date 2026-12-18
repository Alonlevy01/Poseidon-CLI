import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  FileCode2,
  FolderOpen,
  GitFork,
  ImagePlus,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Terminal,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import poseidonLogo from "../assets/poseidon-logo.png";
import type {
  CallGraphPayload,
  ChatTurn,
  PoseidonState,
  ProvidersPayload,
  SlashCommandMeta,
  ToolEventItem,
} from "../types/poseidon";
import { buildModelOptions } from "../utils/models";
import { CallGraphCard } from "./CallGraphCard";
import { OceanContextGauge } from "./OceanContextGauge";

interface ChatPaneProps {
  state: PoseidonState | null;
  providers: ProvidersPayload | null;
  turns: ChatTurn[];
  isRunning: boolean;
  activeModelCall: { callIndex: number; maxCalls: number; model: string } | null;
  fontSize?: "compact" | "default" | "large";
  onSendPrompt: (text: string, images: Array<{ name: string; data_url: string }>) => void;
  onUpdateSettings: (patch: Record<string, unknown>) => Promise<PoseidonState | null>;
  onCompact: () => void;
  onCancelRun: () => void;
  onSelectFile: (path: string) => void;
  onSwitchWorkspace: () => void;
  onFetchCallGraph: (opts: { path?: string; symbol?: string }) => Promise<CallGraphPayload>;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-lg border border-sky-400/[0.16] bg-[#060E1F]">
      <div className="flex items-center justify-between border-b border-sky-400/[0.12] bg-[#0D1C38] px-3 py-1.5">
        <span className="font-mono text-[10.5px] text-sky-300/80">
          {lang || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-slate-300 transition hover:bg-sky-400/[0.12] hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderFormattedText(content: string) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith("```") && seg.endsWith("```")) {
      const inner = seg.slice(3, -3);
      const nl = inner.indexOf("\n");
      const lang = nl > -1 ? inner.slice(0, nl).trim() : "";
      const code = nl > -1 ? inner.slice(nl + 1) : inner;
      return <CodeBlock key={idx} lang={lang} code={code} />;
    }

    return (
      <div key={idx} className="whitespace-pre-wrap break-words leading-6">
        {seg.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, pIdx) => {
          if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
            return (
              <code
                key={pIdx}
                className="rounded border border-sky-400/[0.18] bg-[#0E1E3B] px-1.5 py-0.5 font-mono text-[11.5px] text-sky-200"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
            return (
              <strong key={pIdx} className="font-semibold text-zinc-100">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </div>
    );
  });
}

function ToolTraceRow({
  ev,
  onSelectFile,
  onFetchCallGraph,
}: {
  ev: ToolEventItem;
  onSelectFile: (path: string) => void;
  onFetchCallGraph: (opts: { path?: string; symbol?: string }) => Promise<CallGraphPayload>;
}) {
  const [open, setOpen] = useState(ev.tool_name === "call_graph");
  const [graph, setGraph] = useState<CallGraphPayload | null>(null);
  const [loadingGraph, setLoadingGraph] = useState(false);

  const isCallGraph = ev.tool_name === "call_graph";
  const isSearch =
    ev.tool_name === "hybrid_search" ||
    ev.tool_name === "semantic_search" ||
    ev.tool_name === "search_text";

  useEffect(() => {
    if (!open || !isCallGraph || graph || loadingGraph) return;
    let cancelled = false;
    setLoadingGraph(true);

    const symMatch = /for '([^']+)'/.exec(ev.summary);
    const fileMatch = /for ([^\s()]+\.py)/.exec(ev.summary);
    const opts = symMatch
      ? { symbol: symMatch[1] }
      : fileMatch
        ? { path: fileMatch[1] }
        : {};

    onFetchCallGraph(opts)
      .then((data) => {
        if (!cancelled) setGraph(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingGraph(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, isCallGraph, graph, loadingGraph, ev.summary, onFetchCallGraph]);

  return (
    <div className="overflow-hidden rounded-lg border border-sky-400/[0.14] bg-[#0B172E]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-2.5 py-1.5 text-left text-xs transition hover:bg-sky-400/[0.06]"
      >
        <div className="flex min-w-0 items-center gap-2">
          {open ? (
            <ChevronDown className="h-3 w-3 shrink-0 text-zinc-500" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 text-zinc-500" />
          )}
          {isCallGraph ? (
            <GitFork className="h-3 w-3 shrink-0 text-amber-400" />
          ) : isSearch ? (
            <Search className="h-3 w-3 shrink-0 text-cyan-400" />
          ) : (
            <Wrench className="h-3 w-3 shrink-0 text-zinc-400" />
          )}
          <span className="font-mono text-[11.5px] font-medium text-zinc-200">
            {ev.tool_name}
          </span>
          <span className="truncate text-[11px] text-zinc-500">{ev.summary}</span>
        </div>

        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            ev.ok ? "bg-emerald-400/90" : "bg-rose-400"
          }`}
        />
      </button>

      {open && (
        <div className="border-t border-sky-400/[0.1] bg-[#060E1F] px-3 py-2 text-xs text-slate-300">
          <div className="mb-1 flex items-center justify-between font-mono text-[10.5px] text-zinc-500">
            <span>step #{ev.call_index}</span>
            <span>{ev.ok ? "ok" : "error"}</span>
          </div>
          <div className="font-mono text-[11px] text-zinc-300">{ev.summary}</div>

          {isCallGraph && (
            <div className="mt-2">
              {loadingGraph ? (
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />
                  <span>Analyzing AST dependency graph...</span>
                </div>
              ) : graph ? (
                <CallGraphCard graph={graph} onSelectFile={onSelectFile} />
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ThinkingBlock({
  thinking,
  streaming,
}: {
  thinking: string;
  streaming?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-lg border border-sky-400/[0.16] bg-[#0B172E]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[11.5px] text-slate-300 transition hover:bg-sky-400/[0.06] hover:text-sky-100"
      >
        <span className="flex items-center gap-1.5">
          {open ? (
            <ChevronDown className="h-3 w-3 text-sky-400/70" />
          ) : (
            <ChevronRight className="h-3 w-3 text-sky-400/70" />
          )}
          <Brain className="h-3 w-3 text-sky-400" />
          <span>{streaming ? "Thinking..." : "Thought process"}</span>
        </span>
        <span className="font-mono text-[10px] text-slate-400">
          {thinking.length} chars
        </span>
      </button>
      {open && (
        <div className="max-h-56 overflow-y-auto border-t border-sky-400/[0.1] bg-[#060E1F] px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-300">
          {thinking}
        </div>
      )}
    </div>
  );
}

export function ChatPane({
  state,
  providers,
  turns,
  isRunning,
  activeModelCall,
  fontSize = "default",
  onSendPrompt,
  onUpdateSettings,
  onCompact,
  onCancelRun,
  onSelectFile,
  onSwitchWorkspace,
  onFetchCallGraph,
}: ChatPaneProps) {
  const modelOptions = useMemo(
    () => buildModelOptions(state, providers),
    [state, providers]
  );
  const textSizeClass =
    fontSize === "compact"
      ? "text-[12.5px]"
      : fontSize === "large"
        ? "text-[15px]"
        : "text-[13.5px]";
  const [input, setInput] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [attachedImages, setAttachedImages] = useState<
    Array<{ name: string; data_url: string }>
  >([]);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionDismissed, setMentionDismissed] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, isRunning]);

  const slashSuggestions: SlashCommandMeta[] = useMemo(() => {
    if (!input.startsWith("/") || input.includes("\n") || slashDismissed) return [];
    const token = input.split(/\s+/)[0].toLowerCase();
    const all = state?.slash_commands || [];
    return all.filter((c) => c.name.toLowerCase().startsWith(token)).slice(0, 8);
  }, [input, state?.slash_commands, slashDismissed]);

  const mentionMatch = useMemo(() => {
    if (mentionDismissed || slashSuggestions.length > 0) return null;
    const before = input.slice(0, cursorPos || input.length);
    const m = /(^|\s)@([^\s@]*)$/.exec(before);
    if (!m) return null;
    const query = m[2].toLowerCase();
    const startIdx = before.length - m[2].length - 1;
    const allFiles = state?.files || [];
    const matched = allFiles
      .filter((f) => !query || f.toLowerCase().includes(query))
      .sort((a, b) => {
        const aBase = a.split("/").pop()?.toLowerCase() || a;
        const bBase = b.split("/").pop()?.toLowerCase() || b;
        const aStarts = query && aBase.startsWith(query) ? 0 : 1;
        const bStarts = query && bBase.startsWith(query) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.length - b.length;
      })
      .slice(0, 8);
    if (matched.length === 0) return null;
    return { startIdx, endIdx: before.length, files: matched };
  }, [input, cursorPos, state?.files, mentionDismissed, slashSuggestions.length]);

  useEffect(() => {
    setSlashIndex(0);
  }, [slashSuggestions.length, input]);

  useEffect(() => {
    setMentionIndex(0);
  }, [mentionMatch?.files.length, input]);

  const applyMentionFile = (relPath: string) => {
    if (!mentionMatch) return;
    const nextText =
      input.slice(0, mentionMatch.startIdx) +
      `@${relPath} ` +
      input.slice(mentionMatch.endIdx);
    const nextCursor = mentionMatch.startIdx + relPath.length + 2;
    setInput(nextText);
    setCursorPos(nextCursor);
    setMentionDismissed(true);
    window.setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    }, 0);
  };

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed && attachedImages.length === 0) return;
    onSendPrompt(trimmed, attachedImages);
    setInput("");
    setAttachedImages([]);
    setSlashDismissed(false);
  };

  const applySlashCommand = (cmd: SlashCommandMeta, executeImmediately = false) => {
    if (executeImmediately && !cmd.usage.includes("<")) {
      onSendPrompt(cmd.name, []);
      setInput("");
      setSlashDismissed(false);
      return;
    }
    setInput(`${cmd.name} `);
    setSlashDismissed(true);
    textareaRef.current?.focus();
  };

  const handleAttachFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .slice(0, 4)
      .forEach((file) => {
        if (!file.type.startsWith("image/")) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            setAttachedImages((prev) =>
              [...prev, { name: file.name, data_url: reader.result as string }].slice(0, 4)
            );
          }
        };
        reader.readAsDataURL(file);
      });
  };

  return (
    <section className="poseidon-ocean-canvas flex min-w-0 flex-1 flex-col">
      {/* Subtle Active Status Strip (only visible when running or memory loaded) */}
      {(isRunning || (state?.memory_sources?.length ?? 0) > 0) && (
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-sky-400/[0.12] bg-[#081326]/60 px-6 text-[11px] text-sky-300/70">
          <div className="flex items-center gap-2 truncate font-mono">
            <span className="text-sky-300">{state?.mode || "agent"}</span>
            {state?.memory_sources?.length ? (
              <>
                <span className="text-sky-700">·</span>
                <span className="text-slate-300">{state.memory_sources.join(", ")}</span>
              </>
            ) : null}
          </div>

          {isRunning && (
            <div className="flex items-center gap-2 text-cyan-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span className="font-mono text-[11px]">
                {activeModelCall
                  ? `call ${activeModelCall.callIndex}/${activeModelCall.maxCalls}`
                  : "running"}
              </span>
              <button
                type="button"
                onClick={onCancelRun}
                title="Stop active run"
                className="flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/20"
              >
                <Square className="h-2.5 w-2.5" />
                <span>Stop</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Centered Thread Stream */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        {turns.length === 0 ? (
          <div className="mx-auto flex h-full max-w-[640px] flex-col justify-center pb-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={poseidonLogo}
                  alt="Poseidon"
                  className="h-9 w-9 shrink-0 rounded-lg border border-sky-400/30 shadow-[0_0_16px_rgba(56,189,248,0.2)]"
                />
                <div className="min-w-0">
                  <h1 className="bg-gradient-to-r from-sky-100 via-cyan-200 to-blue-300 bg-clip-text text-base font-semibold tracking-tight text-transparent">
                    Poseidon
                  </h1>
                  <p className="truncate font-mono text-[11.5px] text-slate-400">
                    {state?.mode === "chat"
                      ? "Pure Chat Mode · No folder attached"
                      : state?.workspace || "Local Workspace"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSwitchWorkspace}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/25 bg-sky-500/[0.12] px-3 py-1.5 text-xs font-medium text-sky-100 transition hover:border-sky-400/45 hover:bg-sky-500/[0.22]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-sky-300" />
                <span>Choose folder</span>
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {[
                {
                  cmd: "/doctor",
                  title: "Environment diagnostics",
                  sub: "Check local engine, Docker sandbox & tools",
                },
                {
                  cmd: "/tools",
                  title: "Inspect active tools",
                  sub: "Built-in, plugins, and connected MCP tools",
                },
                {
                  cmd: "Summarize this codebase architecture and key modules.",
                  title: "Map codebase architecture",
                  sub: "Read-only exploration using hybrid search",
                },
                {
                  cmd: "/help",
                  title: "All slash commands",
                  sub: "100% terminal parity inside desktop",
                },
              ].map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSendPrompt(item.cmd, [])}
                  className="group flex flex-col rounded-lg border border-sky-400/[0.14] bg-[#0B172E]/90 px-3.5 py-2.5 text-left transition hover:border-sky-400/40 hover:bg-[#102242]"
                >
                  <span className="text-xs font-medium text-sky-100 group-hover:text-white">
                    {item.title}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-400">{item.sub}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-[760px] space-y-6">
            {turns.map((turn) => {
              if (turn.role === "user") {
                return (
                  <div
                    key={turn.id}
                    className={`rounded-xl border border-sky-400/[0.2] bg-gradient-to-r from-[#0E203F] to-[#0B1933] px-4 py-3 ${textSizeClass} text-sky-50 shadow-xs`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 select-none font-mono text-xs text-sky-400">
                        &gt;
                      </span>
                      <div className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-6">
                        {turn.content}
                      </div>
                    </div>
                    {turn.images?.length ? (
                      <div className="mt-2.5 flex flex-wrap gap-2 pl-5">
                        {turn.images.map((src, i) => (
                          <img
                            key={i}
                            src={src}
                            alt="Attachment"
                            className="h-16 w-16 rounded-md border border-white/[0.1] object-cover"
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              }

              if (turn.role === "system") {
                const cmd = turn.commandResult;
                return (
                  <div
                    key={turn.id}
                    className="rounded-xl border border-sky-400/[0.16] bg-[#0B172E]/95 p-3.5 text-xs text-slate-200"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 font-medium text-sky-100">
                        <Terminal className="h-3.5 w-3.5 text-sky-400" />
                        <span>{cmd?.title || "System"}</span>
                      </div>
                      {cmd && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            cmd.ok
                              ? "bg-sky-500/20 text-sky-200 ring-1 ring-inset ring-sky-400/25"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {cmd.command}
                        </span>
                      )}
                    </div>

                    {turn.error ? (
                      <div className="text-rose-300">{turn.error}</div>
                    ) : (
                      turn.content && (
                        <div className="text-slate-200">{renderFormattedText(turn.content)}</div>
                      )
                    )}

                    {cmd?.code && (
                      <pre className="mt-2 max-h-60 overflow-auto rounded-lg border border-sky-400/[0.14] bg-[#060E1F] p-3 font-mono text-[11px] text-sky-100">
                        {cmd.code}
                      </pre>
                    )}

                    {cmd?.kind === "table" && cmd.columns && cmd.rows && (
                      <div className="mt-2.5 overflow-x-auto rounded-lg border border-sky-400/[0.14]">
                        <table className="w-full border-collapse text-left text-[11.5px]">
                          <thead className="bg-[#060E1F] text-sky-300/80">
                            <tr>
                              {cmd.columns.map((col) => (
                                <th
                                  key={col}
                                  className="border-b border-sky-400/[0.12] px-3 py-1.5 font-medium"
                                >
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-sky-400/[0.08]">
                            {cmd.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-sky-400/[0.05]">
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`px-3 py-1.5 ${
                                      cIdx === 0 ? "font-mono text-sky-300" : "text-slate-200"
                                    }`}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {cmd?.kind === "files" && cmd.files && (
                      <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
                        {cmd.files.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => onSelectFile(f)}
                            className="rounded border border-sky-400/[0.15] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-slate-200 hover:border-sky-400/45 hover:text-sky-100"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}

                    {cmd?.kind === "search_hits" && cmd.hits && (
                      <div className="mt-2 space-y-1">
                        {cmd.hits.map((h, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => onSelectFile(h.path)}
                            className="flex w-full items-center justify-between rounded border border-sky-400/[0.15] bg-[#060E1F] px-2.5 py-1.5 text-left hover:border-sky-400/45"
                          >
                            <span className="font-mono text-[11px] text-sky-300">
                              {h.location}
                            </span>
                            <span className="truncate pl-3 text-[11px] text-slate-400">
                              {h.symbol}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              // Assistant Turn
              return (
                <div key={turn.id} className="space-y-3 pl-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <img src={poseidonLogo} alt="" className="h-4 w-4 rounded" />
                      <span className="font-medium text-zinc-200">Poseidon</span>
                      {turn.streaming && (
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
                      )}
                    </div>
                    {turn.elapsedSeconds !== undefined && (
                      <span className="font-mono text-[10.5px] text-zinc-500">
                        {turn.callsMade}/{turn.maxCalls} calls · {turn.elapsedSeconds.toFixed(2)}s
                      </span>
                    )}
                  </div>

                  {/* Collapsible Thinking Trace */}
                  {turn.thinking ? (
                    <ThinkingBlock thinking={turn.thinking} streaming={turn.streaming} />
                  ) : null}

                  {/* Minimalist Tool Trace Timeline */}
                  {turn.toolEvents?.length ? (
                    <div className="space-y-1.5 border-l border-white/[0.08] pl-3">
                      {turn.toolEvents.map((ev, idx) => (
                        <ToolTraceRow
                          key={`${ev.tool_call_id}-${idx}`}
                          ev={ev}
                          onSelectFile={onSelectFile}
                          onFetchCallGraph={onFetchCallGraph}
                        />
                      ))}
                    </div>
                  ) : null}

                  {/* Assistant Markdown Output */}
                  {turn.content ? (
                    <div className={`${textSizeClass} text-zinc-200`}>
                      {renderFormattedText(turn.content)}
                      {turn.streaming && (
                        <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-cyan-400 align-middle" />
                      )}
                    </div>
                  ) : turn.streaming ? (
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                      <span>Working...</span>
                    </div>
                  ) : null}

                  {/* Error Banner */}
                  {turn.error && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/[0.08] px-3 py-2.5 text-xs text-rose-200">
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span className="leading-relaxed">{turn.error}</span>
                    </div>
                  )}

                  {/* Sandbox Test Verification */}
                  {turn.testResult && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        turn.testResult.verified
                          ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-200"
                          : "border-amber-500/25 bg-amber-500/[0.07] text-amber-200"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        {turn.testResult.verified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                        )}
                        Tests:{" "}
                        {turn.testResult.verified
                          ? `${turn.testResult.passed}/${turn.testResult.total} passed`
                          : turn.testResult.unverified_reason || "Unverified"}
                      </span>
                    </div>
                  )}

                  {/* Opt-In Reviewer Report */}
                  {turn.reviewReport && !turn.reviewReport.skipped_reason && (
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        turn.reviewReport.approved
                          ? "border-cyan-500/25 bg-cyan-500/[0.07] text-cyan-100"
                          : "border-amber-500/35 bg-amber-500/[0.08] text-amber-100"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-medium">
                        <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                        <span>
                          Reviewer:{" "}
                          {turn.reviewReport.approved
                            ? "Approved"
                            : `Changes Requested (${turn.reviewReport.severity})`}
                        </span>
                      </div>
                      {turn.reviewReport.summary && (
                        <p className="mt-1 text-zinc-300">{turn.reviewReport.summary}</p>
                      )}
                      {turn.reviewReport.issues?.length ? (
                        <ul className="mt-2 space-y-1 border-t border-white/[0.06] pt-2">
                          {turn.reviewReport.issues.map((issue, i) => (
                            <li key={i} className="text-[11.5px]">
                              <span className="font-mono text-amber-300">
                                [{issue.file}
                                {issue.line ? `:${issue.line}` : ""}]
                              </span>{" "}
                              {issue.description}
                              {issue.fix && (
                                <div className="pl-3 text-zinc-400">Fix: {issue.fix}</div>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Prompt Composer Dock */}
      <div className="relative shrink-0 px-6 pb-4 pt-2">
        <div className="relative mx-auto max-w-[820px]">
          {/* `@file` Mention Autocomplete Popover */}
          {mentionMatch && (
            <div className="absolute bottom-full left-0 right-0 z-30 mb-2 max-w-md overflow-hidden rounded-xl border border-sky-400/25 bg-[#0B172E] shadow-2xl">
              <div className="border-b border-sky-400/[0.12] px-3 py-1.5 font-mono text-[10px] text-sky-300/70">
                ATTACH @FILE · ↑↓ · ENTER / TAB
              </div>
              <div className="max-h-56 overflow-y-auto p-1">
                {mentionMatch.files.map((filePath, idx) => (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => applyMentionFile(filePath)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      idx === mentionIndex
                        ? "bg-sky-500/[0.2] text-sky-50"
                        : "text-slate-300 hover:bg-sky-400/[0.08]"
                    }`}
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="truncate font-mono text-[11.5px]">{filePath}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* `/` Slash Command Picker Popover */}
          {slashSuggestions.length > 0 && (
            <div className="absolute bottom-full left-0 right-0 z-30 mb-2 max-w-md overflow-hidden rounded-xl border border-sky-400/25 bg-[#0B172E] shadow-2xl">
              <div className="border-b border-sky-400/[0.12] px-3 py-1.5 font-mono text-[10px] text-sky-300/70">
                COMMANDS · ↑↓ · ENTER
              </div>
              <div className="max-h-56 overflow-y-auto p-1">
                {slashSuggestions.map((cmd, idx) => (
                  <button
                    key={cmd.name}
                    type="button"
                    onClick={() => applySlashCommand(cmd, true)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      idx === slashIndex
                        ? "bg-sky-500/[0.2] text-sky-50"
                        : "text-slate-300 hover:bg-sky-400/[0.08]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono font-medium text-sky-300">
                        {cmd.name}
                      </span>
                      <span className="truncate text-[11.5px] text-slate-300">
                        {cmd.desc}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {cmd.usage}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-sky-400/[0.22] bg-[#0D1B34]/95 p-2.5 shadow-[0_12px_36px_rgba(2,8,23,0.65),0_0_24px_rgba(14,165,233,0.09)] transition focus-within:border-sky-400/50 focus-within:shadow-[0_12px_36px_rgba(2,8,23,0.7),0_0_28px_rgba(56,189,248,0.18)]">
            {attachedImages.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5 px-1">
                {attachedImages.map((img, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-1 text-[11px]"
                  >
                    <img
                      src={img.data_url}
                      alt={img.name}
                      className="h-5 w-5 rounded object-cover"
                    />
                    <span className="max-w-[110px] truncate text-zinc-300">{img.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedImages((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setCursorPos(e.target.selectionStart ?? e.target.value.length);
                setSlashDismissed(false);
                setMentionDismissed(false);
              }}
              onClick={(e) =>
                setCursorPos(e.currentTarget.selectionStart ?? input.length)
              }
              onKeyUp={(e) =>
                setCursorPos(e.currentTarget.selectionStart ?? input.length)
              }
              onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                const imgs: File[] = [];
                for (const item of Array.from(items)) {
                  if (item.type.startsWith("image/")) {
                    const f = item.getAsFile();
                    if (f) imgs.push(f);
                  }
                }
                if (imgs.length) {
                  const dt = new DataTransfer();
                  imgs.forEach((f) => dt.items.add(f));
                  handleAttachFiles(dt.files);
                }
              }}
              onKeyDown={(e) => {
                if (mentionMatch) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setMentionIndex((i) => (i + 1) % mentionMatch.files.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setMentionIndex(
                      (i) =>
                        (i - 1 + mentionMatch.files.length) % mentionMatch.files.length
                    );
                    return;
                  }
                  if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
                    e.preventDefault();
                    applyMentionFile(mentionMatch.files[mentionIndex]);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setMentionDismissed(true);
                    return;
                  }
                }

                if (slashSuggestions.length > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSlashIndex((i) => (i + 1) % slashSuggestions.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSlashIndex(
                      (i) => (i - 1 + slashSuggestions.length) % slashSuggestions.length
                    );
                    return;
                  }
                  if (e.key === "Tab") {
                    e.preventDefault();
                    applySlashCommand(slashSuggestions[slashIndex], false);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setSlashDismissed(true);
                    return;
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    applySlashCommand(slashSuggestions[slashIndex], true);
                    return;
                  }
                }

                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ask Poseidon to edit, debug, or inspect... (/ commands, @file)"
              className="w-full resize-none bg-transparent px-1.5 text-[13.5px] leading-6 text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 pt-2 text-xs">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleAttachFiles(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/[0.16] bg-[#060E1F] text-sky-300/80 transition hover:border-sky-400/45 hover:text-sky-100"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInput("/");
                    setSlashDismissed(false);
                    textareaRef.current?.focus();
                  }}
                  title="Slash commands"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/[0.16] bg-[#060E1F] font-mono text-xs font-medium text-sky-300/80 transition hover:border-sky-400/45 hover:text-sky-100"
                >
                  /
                </button>

                {/* Tactile Light-Switch Toggle: Agent <-> Chat (No Folder) */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={state?.mode === "chat"}
                  aria-label="Toggle Agent or Chat mode"
                  onClick={() =>
                    void onUpdateSettings({
                      mode: state?.mode === "chat" ? "agent" : "chat",
                    })
                  }
                  title={
                    state?.mode === "chat"
                      ? "Pure Chat Mode (no folder access) — click switch for Agent mode"
                      : "Agent Mode (workspace access) — click switch for Pure Chat mode"
                  }
                  className="flex h-8 items-center gap-2 rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2.5 text-xs transition hover:border-sky-400/45"
                >
                  <span
                    className={`font-medium transition ${
                      state?.mode !== "chat" ? "text-sky-100" : "text-slate-500"
                    }`}
                  >
                    Agent
                  </span>
                  <span
                    className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-full border transition-colors ${
                      state?.mode === "chat"
                        ? "border-cyan-400/60 bg-cyan-500/30"
                        : "border-sky-400/35 bg-blue-900/60"
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 transform rounded-full shadow-sm transition-transform ${
                        state?.mode === "chat"
                          ? "translate-x-[17px] bg-cyan-300"
                          : "translate-x-[2px] bg-sky-300"
                      }`}
                    />
                  </span>
                  <span
                    className={`font-medium transition ${
                      state?.mode === "chat" ? "text-cyan-300" : "text-slate-500"
                    }`}
                  >
                    Chat
                  </span>
                </button>

                {/* Inline Active Model Selector */}
                <label className="flex h-8 min-w-0 items-center gap-1.5 rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2 text-xs text-sky-100 transition hover:border-sky-400/45">
                  <Cpu className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <select
                    aria-label="Active Model"
                    value={state?.model || ""}
                    onChange={(e) => void onUpdateSettings({ model: e.target.value })}
                    className="max-w-[205px] cursor-pointer truncate bg-transparent font-mono text-xs text-sky-100 focus:outline-none"
                  >
                    {modelOptions.localOnline.length > 0 && (
                      <optgroup label="Local (Online)" className="bg-[#0B172E]">
                        {modelOptions.localOnline.map((m) => (
                          <option key={m.id} value={m.id} className="bg-[#0B172E]">
                            {m.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {modelOptions.customSaved.length > 0 && (
                      <optgroup label="Saved Custom" className="bg-[#0B172E]">
                        {modelOptions.customSaved.map((id) => (
                          <option key={id} value={id} className="bg-[#0B172E]">
                            {id}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {modelOptions.cloudRecommended.length > 0 && (
                      <optgroup label="Cloud" className="bg-[#0B172E]">
                        {modelOptions.cloudRecommended.map((m) => (
                          <option key={m.id} value={m.id} className="bg-[#0B172E]">
                            {m.id}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>

                {/* Inline Thinking Effort Selector */}
                <label
                  title="Reasoning / thinking effort (MyQwenEngine Qwen4, OpenAI, Gemini, Claude, OpenRouter)"
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2 text-xs text-sky-100 transition hover:border-sky-400/45"
                >
                  <Brain
                    className={`h-3.5 w-3.5 shrink-0 ${
                      (state?.reasoning_effort || "off") !== "off"
                        ? "text-amber-400"
                        : "text-sky-400/70"
                    }`}
                  />
                  <select
                    aria-label="Thinking Effort"
                    value={state?.reasoning_effort || "off"}
                    onChange={(e) =>
                      void onUpdateSettings({ reasoning_effort: e.target.value })
                    }
                    className="cursor-pointer bg-transparent font-mono text-xs text-sky-100 focus:outline-none"
                  >
                    <option value="off" className="bg-[#0B172E]">
                      Think: Off
                    </option>
                    <option value="low" className="bg-[#0B172E]">
                      Think: Low
                    </option>
                    <option value="medium" className="bg-[#0B172E]">
                      Think: Med
                    </option>
                    <option value="high" className="bg-[#0B172E]">
                      Think: High
                    </option>
                    <option value="xhigh" className="bg-[#0B172E]">
                      Think: XHigh
                    </option>
                  </select>
                </label>

                {/* Poseidon Ocean Context Depth Gauge (opens breakdown popover) */}
                <OceanContextGauge
                  tokensEst={
                    state?.context_tokens_est ?? Math.floor((state?.context_chars ?? 0) / 4)
                  }
                  limitTokens={state?.context_limit_tokens ?? 32000}
                  messageCount={state?.message_count ?? 0}
                  breakdown={state?.context_breakdown}
                  onCompact={onCompact}
                />
              </div>

              {isRunning ? (
                <button
                  type="button"
                  aria-label="Stop"
                  title="Stop active run"
                  onClick={onCancelRun}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 text-xs font-medium text-rose-200 ring-1 ring-rose-500/40 transition hover:bg-rose-500/30"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Send"
                  disabled={!input.trim() && attachedImages.length === 0}
                  onClick={handleSubmit}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow-[0_0_16px_rgba(14,165,233,0.35)] transition hover:from-sky-300 hover:to-blue-500 disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#112242] disabled:text-slate-500 disabled:shadow-none"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
