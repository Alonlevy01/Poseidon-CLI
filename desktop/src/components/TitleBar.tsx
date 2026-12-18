import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ChevronDown,
  Copy,
  Minus,
  PanelLeft,
  PanelRight,
  Search,
  Settings,
  Square,
  X,
} from "lucide-react";
import poseidonLogo from "../assets/poseidon-logo.png";
import type { PoseidonState, ProvidersPayload } from "../types/poseidon";

interface TitleBarProps {
  state: PoseidonState | null;
  providers: ProvidersPayload | null;
  connected: boolean;
  sidebarOpen: boolean;
  diffPaneOpen: boolean;
  hasPendingDiff: boolean;
  onToggleSidebar: () => void;
  onToggleDiffPane: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onSwitchWorkspace: () => void;
  onTogglePlanMode: () => void;
  onToggleReviewer: () => void;
}

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function formatEngineLabel(
  state: PoseidonState | null,
  providers: ProvidersPayload | null
): { label: string; online: boolean } {
  const model = state?.model || "lmstudio:qwen4-35b-a3b";
  const lower = model.toLowerCase();
  const isLocal =
    lower.startsWith("lmstudio:") ||
    lower.startsWith("ollama:") ||
    lower.startsWith("local:");
  const lmUrl = state?.lmstudio_base_url || "";
  const isMyQwen =
    isLocal && (lmUrl.includes("8080") || state?.local_ai_base_url?.includes("8080"));

  const cleanModel = model.includes(":") ? model.split(":").slice(1).join(":") : model;
  const displayModel = cleanModel
    .replace(/qwen4-35b-a3b/i, "Qwen4-35B-A3B")
    .slice(0, 26);

  if (isLocal) {
    const providerKey = lower.startsWith("ollama:")
      ? "ollama"
      : lower.startsWith("local:")
        ? "local"
        : "lmstudio";
    const probe = providers?.local?.[providerKey];
    const online = probe ? probe.reachable : true;
    const prefix = isMyQwen ? "MyQwenEngine" : providerKey === "ollama" ? "Ollama" : "Local";
    return { label: `${prefix} · ${displayModel}`, online };
  }

  return { label: displayModel, online: true };
}

export function TitleBar({
  state,
  providers,
  connected,
  sidebarOpen,
  diffPaneOpen,
  hasPendingDiff,
  onToggleSidebar,
  onToggleDiffPane,
  onOpenPalette,
  onOpenSettings,
  onSwitchWorkspace,
  onTogglePlanMode,
  onToggleReviewer,
}: TitleBarProps) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriEnv()) return;
    const win = getCurrentWindow();
    win.isMaximized().then(setMaximized).catch(() => {});
  }, []);

  const engine = formatEngineLabel(state, providers);

  const handleMinimize = async () => {
    if (!isTauriEnv()) return;
    await getCurrentWindow().minimize();
  };

  const handleMaximize = async () => {
    if (!isTauriEnv()) return;
    const win = getCurrentWindow();
    await win.toggleMaximize();
    setMaximized(await win.isMaximized());
  };

  const handleClose = async () => {
    if (!isTauriEnv()) return;
    await getCurrentWindow().close();
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-10 shrink-0 select-none items-center justify-between border-b border-white/[0.07] bg-[#0D0D10] pl-2.5 text-xs"
    >
      {/* Left: Sidebar Toggle + Clean Breadcrumb */}
      <div className="flex min-w-0 items-center gap-1.5" data-tauri-drag-region>
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? "Hide Sidebar (Ctrl+B)" : "Show Sidebar (Ctrl+B)"}
          className={`rounded-md p-1.5 transition ${
            sidebarOpen
              ? "text-zinc-300 hover:bg-white/[0.06]"
              : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          }`}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>

        <div className="flex items-center gap-2 pl-0.5" data-tauri-drag-region>
          <img
            src={poseidonLogo}
            alt="Poseidon"
            className="h-4 w-4 rounded object-cover"
            draggable={false}
          />
          <span className="font-medium tracking-tight text-zinc-200">Poseidon</span>
        </div>

        <span className="text-zinc-700">/</span>

        <button
          type="button"
          onClick={onSwitchWorkspace}
          title={
            state?.mode === "chat"
              ? "Pure Chat Mode (no folder attached) — click to open a workspace"
              : state?.workspace || "Switch Workspace Folder"
          }
          className="flex max-w-[190px] items-center gap-1 rounded-md px-1.5 py-1 text-zinc-300 transition hover:bg-white/[0.06] hover:text-zinc-100"
        >
          <span className="truncate font-mono text-[11.5px]">
            {state?.mode === "chat"
              ? "Chat Only"
              : state?.workspace_folder || "Workspace"}
          </span>
          <ChevronDown className="h-3 w-3 shrink-0 text-zinc-500" />
        </button>
      </div>

      {/* Center: Quiet Command Trigger */}
      <div className="flex flex-1 justify-center px-6" data-tauri-drag-region>
        <button
          type="button"
          onClick={onOpenPalette}
          className="flex h-7 w-full max-w-sm items-center justify-between gap-2 rounded-md border border-white/[0.07] bg-[#09090B]/90 px-2.5 text-[11.5px] text-zinc-500 transition hover:border-white/[0.14] hover:text-zinc-300"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3 w-3 shrink-0 text-zinc-600" />
            <span className="truncate">Search commands, files, sessions...</span>
          </span>
          <kbd className="shrink-0 rounded border border-white/[0.08] bg-[#131317] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Right: Quiet Telemetry + Native Window Controls */}
      <div className="flex h-full items-center">
        <div className="flex items-center gap-1 pr-2">
          <button
            type="button"
            onClick={onOpenSettings}
            title="Engine & Provider Settings"
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-white/[0.06]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                !connected
                  ? "bg-rose-400"
                  : engine.online
                    ? "bg-emerald-400"
                    : "bg-amber-400"
              }`}
            />
            <span className="max-w-[185px] truncate font-mono text-[11px]">
              {engine.label}
            </span>
          </button>

          <button
            type="button"
            onClick={onTogglePlanMode}
            title="Toggle Read-Only Plan Mode (/plan)"
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
              state?.plan_mode
                ? "bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-500/30"
                : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-300"
            }`}
          >
            Plan Mode: {state?.plan_mode ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={onToggleReviewer}
            title="Toggle Opt-In Post-Edit Reviewer (/reviewer)"
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
              state?.enable_reviewer
                ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-inset ring-cyan-500/30"
                : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-300"
            }`}
          >
            Reviewer: {state?.enable_reviewer ? "ON" : "Opt-in"}
          </button>

          <button
            type="button"
            onClick={onToggleDiffPane}
            title="Toggle Inspector / Diff Pane (Ctrl+\)"
            className={`relative ml-0.5 rounded-md p-1.5 transition ${
              diffPaneOpen
                ? "bg-white/[0.08] text-zinc-100"
                : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
            {hasPendingDiff && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Settings"
            className="rounded-md p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Native Windows 11 Window Controls (hidden in browser WebApp mode) */}
        {isTauriEnv() && (
          <div className="flex h-full items-center border-l border-white/[0.06]">
            <button
              type="button"
              onClick={handleMinimize}
              aria-label="Minimize"
              className="flex h-full w-11 items-center justify-center text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleMaximize}
              aria-label={maximized ? "Restore" : "Maximize"}
              className="flex h-full w-11 items-center justify-center text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100"
            >
              {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="flex h-full w-11 items-center justify-center text-zinc-400 transition hover:bg-rose-600 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
