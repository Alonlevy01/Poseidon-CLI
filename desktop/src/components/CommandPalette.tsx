import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  FolderOpen,
  History,
  Search,
  Settings,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import type { PoseidonState } from "../types/poseidon";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: "command" | "file" | "session" | "action";
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  state: PoseidonState | null;
  onClose: () => void;
  onRunCommand: (cmd: string) => void;
  onSelectFile: (path: string) => void;
  onLoadSession: (sessionId: string) => void;
  onTogglePlanMode: () => void;
  onToggleReviewer: () => void;
  onToggleDiffPane: () => void;
  onSwitchWorkspace: () => void;
  onOpenSettings: () => void;
  onCompact: () => void;
  onUndo: () => void;
}

export function CommandPalette({
  open,
  state,
  onClose,
  onRunCommand,
  onSelectFile,
  onLoadSession,
  onTogglePlanMode,
  onToggleReviewer,
  onToggleDiffPane,
  onSwitchWorkspace,
  onOpenSettings,
  onCompact,
  onUndo,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items: PaletteItem[] = useMemo(() => {
    const actions: PaletteItem[] = [
      {
        id: "act-plan",
        group: "Actions",
        label: `Toggle Plan Mode (${state?.plan_mode ? "ON" : "OFF"})`,
        hint: "Read-only safety mode",
        icon: "action",
        onSelect: onTogglePlanMode,
      },
      {
        id: "act-rev",
        group: "Actions",
        label: `Toggle Opt-In Reviewer (${state?.enable_reviewer ? "ON" : "OFF"})`,
        hint: "Post-edit JSON audit",
        icon: "action",
        onSelect: onToggleReviewer,
      },
      {
        id: "act-diff",
        group: "Actions",
        label: "Toggle Inspector / Diff Pane",
        hint: "Ctrl+\\",
        icon: "action",
        onSelect: onToggleDiffPane,
      },
      {
        id: "act-ws",
        group: "Actions",
        label: "Switch Workspace Folder...",
        hint: state?.workspace_folder || "",
        icon: "action",
        onSelect: onSwitchWorkspace,
      },
      {
        id: "act-compact",
        group: "Actions",
        label: "Compact Context",
        hint: "/compact",
        icon: "action",
        onSelect: onCompact,
      },
      {
        id: "act-undo",
        group: "Actions",
        label: "Undo Latest Checkpoint",
        hint: "/undo",
        icon: "action",
        onSelect: onUndo,
      },
      {
        id: "act-settings",
        group: "Actions",
        label: "Settings & Providers",
        hint: "MyQwenEngine, MCP, Doctor",
        icon: "action",
        onSelect: onOpenSettings,
      },
    ];

    const cmds: PaletteItem[] = (state?.slash_commands || []).map((c) => ({
      id: `cmd-${c.name}`,
      group: "Commands",
      label: c.name,
      hint: c.desc,
      icon: "command",
      onSelect: () => onRunCommand(c.name),
    }));

    const sessions: PaletteItem[] = (state?.sessions || []).map((s) => ({
      id: `sess-${s.session_id}`,
      group: "Sessions",
      label: s.title || s.session_id,
      hint: `${s.message_count} msgs`,
      icon: "session",
      onSelect: () => onLoadSession(s.session_id),
    }));

    const files: PaletteItem[] = (state?.files || []).slice(0, 120).map((f) => ({
      id: `file-${f}`,
      group: "Files",
      label: f,
      hint: "Inspect",
      icon: "file",
      onSelect: () => onSelectFile(f),
    }));

    const all = [...actions, ...cmds, ...sessions, ...files];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 18);
    return all
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.hint.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [
    query,
    state,
    onTogglePlanMode,
    onToggleReviewer,
    onToggleDiffPane,
    onSwitchWorkspace,
    onCompact,
    onUndo,
    onOpenSettings,
    onRunCommand,
    onLoadSession,
    onSelectFile,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#020817]/75 pt-20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-sky-400/25 bg-[#0B172E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-sky-400/[0.14] px-4 py-3">
          <Search className="h-4 w-4 text-sky-400/80" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown" && items.length > 0) {
                e.preventDefault();
                setActiveIndex((i) => (i + 1) % items.length);
              } else if (e.key === "ArrowUp" && items.length > 0) {
                e.preventDefault();
                setActiveIndex((i) => (i - 1 + items.length) % items.length);
              } else if (e.key === "Enter" && items[activeIndex]) {
                e.preventDefault();
                items[activeIndex].onSelect();
                onClose();
              }
            }}
            placeholder="Type a command, file path, or session..."
            className="flex-1 bg-transparent text-sm text-sky-50 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="rounded border border-sky-400/20 bg-[#060E1F] px-1.5 py-0.5 font-mono text-[10px] text-sky-300/80">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No matching commands or files.
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition ${
                  idx === activeIndex
                    ? "bg-sky-500/[0.2] text-sky-50 ring-1 ring-inset ring-sky-400/25"
                    : "text-slate-300 hover:bg-sky-400/[0.08]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.icon === "command" ? (
                    <Terminal className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  ) : item.icon === "file" ? (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : item.icon === "session" ? (
                    <History className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : item.id === "act-ws" ? (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
                  ) : item.id === "act-rev" ? (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  ) : item.id === "act-settings" ? (
                    <Settings className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <Zap className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
                  )}
                  <span className="truncate font-medium">{item.label}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="max-w-[190px] truncate text-[11px] text-slate-400">
                    {item.hint}
                  </span>
                  <span className="rounded border border-sky-400/[0.12] bg-[#060E1F] px-1.5 py-0.5 font-mono text-[10px] text-sky-300/75">
                    {item.group}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
