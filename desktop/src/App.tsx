import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { ChatPane } from "./components/ChatPane";
import { CommandPalette } from "./components/CommandPalette";
import { DiffPane, type RightPaneTab } from "./components/DiffPane";
import {
  SettingsDrawer,
  type DesktopUiPrefs,
} from "./components/SettingsDrawer";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { WorkspaceLauncher } from "./components/WorkspaceLauncher";
import { usePoseidonSocket } from "./hooks/usePoseidonSocket";
import type { CallGraphPayload } from "./types/poseidon";

const RECENT_WS_KEY = "poseidon.recentWorkspaces";
const UI_PREFS_KEY = "poseidon.uiPrefs";

const DEFAULT_PREFS: DesktopUiPrefs = {
  fontSize: "default",
  defaultSplitDiff: true,
  autoOpenDiff: true,
};

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const {
    needsWorkspacePicker,
    dismissWorkspacePicker,
    nativeRecentWorkspaces,
    connected,
    bootError,
    state,
    turns,
    isRunning,
    activeModelCall,
    pendingDiff,
    gitDiff,
    providers,
    sendPrompt,
    respondDiffApproval,
    updateSettings,
    runSlashCommand,
    loadSession,
    clearSession,
    deleteSession,
    switchWorkspace,
    fetchFile,
    fetchCallGraph,
    fetchGitDiff,
    fetchProviders,
    fetchDoctor,
    fetchMcp,
    undoLast,
    compactNow,
    cancelRun,
    saveLocalUrls,
    saveProviderKey,
    addCustomModel,
    removeCustomModel,
    addMcpServer,
    removeMcpServer,
    saveCustomCommand,
    deleteCustomCommand,
  } = usePoseidonSocket();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [diffPaneOpen, setDiffPaneOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightPaneTab>("diff");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderPathDraft, setFolderPathDraft] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{
    path: string;
    lines: number;
    content: string;
  } | null>(null);
  const [callGraph, setCallGraph] = useState<CallGraphPayload | null>(null);
  const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>(() =>
    loadStoredJson<string[]>(RECENT_WS_KEY, [])
  );
  const [uiPrefs, setUiPrefs] = useState<DesktopUiPrefs>(() => ({
    ...DEFAULT_PREFS,
    ...loadStoredJson<Partial<DesktopUiPrefs>>(UI_PREFS_KEY, {}),
  }));

  // Merge Rust-persisted recent workspaces with browser storage and active workspace
  useEffect(() => {
    const candidates = [
      ...(state?.workspace && !needsWorkspacePicker ? [state.workspace] : []),
      ...nativeRecentWorkspaces,
    ].filter((p) => p && !p.toLowerCase().endsWith("\\.poseidon\\scratch"));
    if (candidates.length === 0) return;
    setRecentWorkspaces((prev) => {
      const merged: string[] = [];
      for (const item of [...candidates, ...prev]) {
        if (!item) continue;
        if (!merged.some((x) => x.toLowerCase() === item.toLowerCase())) {
          merged.push(item);
        }
      }
      const next = merged.slice(0, 10);
      try {
        window.localStorage.setItem(RECENT_WS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, [state?.workspace, nativeRecentWorkspaces, needsWorkspacePicker]);

  const handleUpdateUiPrefs = useCallback((patch: Partial<DesktopUiPrefs>) => {
    setUiPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleClearRecentWorkspaces = useCallback(() => {
    const current = state?.workspace ? [state.workspace] : [];
    setRecentWorkspaces(current);
    try {
      window.localStorage.setItem(RECENT_WS_KEY, JSON.stringify(current));
    } catch {
      // Ignore storage error
    }
  }, [state?.workspace]);

  // Global keyboard shortcuts (Ctrl+K palette, Ctrl+B sidebar, Ctrl+\ inspector)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        setDiffPaneOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (pendingDiff && uiPrefs.autoOpenDiff) {
      setDiffPaneOpen(true);
      setRightTab("diff");
    }
  }, [pendingDiff, uiPrefs.autoOpenDiff]);

  const handleSelectFile = useCallback(
    async (relPath: string) => {
      setSelectedFile(relPath);
      setDiffPaneOpen(true);
      setRightTab("preview");
      try {
        const data = await fetchFile(relPath);
        setPreviewFile(data);
      } catch {
        // Ignore read error
      }
    },
    [fetchFile]
  );

  const handleInspectCallGraph = useCallback(
    async (opts: { path?: string; symbol?: string }) => {
      setDiffPaneOpen(true);
      setRightTab("graph");
      try {
        const data = await fetchCallGraph(opts);
        setCallGraph(data);
      } catch {
        // Ignore graph error
      }
    },
    [fetchCallGraph]
  );

  const handleSwitchWorkspace = useCallback(
    async (targetPath?: string) => {
      const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
      if (!targetPath && !inTauri) {
        setFolderPathDraft(state?.workspace || "");
        setFolderError(null);
        setFolderModalOpen(true);
        return;
      }
      try {
        const updated = await switchWorkspace(targetPath);
        if (updated) {
          setSelectedFile(null);
          setPreviewFile(null);
          setCallGraph(null);
          setFolderModalOpen(false);
        }
      } catch (err) {
        setFolderError(err instanceof Error ? err.message : String(err));
      }
    },
    [switchWorkspace, state?.workspace]
  );

  const handleStartChatOnly = useCallback(async () => {
    await updateSettings({ mode: "chat" });
    dismissWorkspacePicker();
  }, [updateSettings, dismissWorkspacePicker]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#060D1A] text-slate-100">
      <TitleBar
        state={state}
        providers={providers}
        connected={connected}
        sidebarOpen={sidebarOpen}
        diffPaneOpen={diffPaneOpen}
        hasPendingDiff={!!pendingDiff}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleDiffPane={() => setDiffPaneOpen((v) => !v)}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onSwitchWorkspace={() => void handleSwitchWorkspace()}
        onTogglePlanMode={() =>
          void updateSettings({ plan_mode: !(state?.plan_mode ?? false) })
        }
        onToggleReviewer={() =>
          void updateSettings({ enable_reviewer: !(state?.enable_reviewer ?? false) })
        }
      />

      {bootError ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
          <div className="text-sm font-semibold text-rose-300">
            Could not start local Poseidon backend
          </div>
          <div className="max-w-lg font-mono text-xs text-zinc-500">{bootError}</div>
        </div>
      ) : !state ? (
        <div className="flex flex-1 items-center justify-center gap-2.5 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          <span className="font-mono">Starting Poseidon engine on 127.0.0.1...</span>
        </div>
      ) : needsWorkspacePicker ? (
        <WorkspaceLauncher
          recentWorkspaces={recentWorkspaces}
          onPickFolder={() => void handleSwitchWorkspace()}
          onSelectRecent={(ws) => void handleSwitchWorkspace(ws)}
          onContinueScratchpad={() => void handleStartChatOnly()}
        />
      ) : (
        <main className="flex min-h-0 flex-1 overflow-hidden">
          {sidebarOpen && (
            <Sidebar
              state={state}
              selectedFile={selectedFile}
              recentWorkspaces={recentWorkspaces}
              onSelectFile={(p) => void handleSelectFile(p)}
              onLoadSession={(id) => void loadSession(id)}
              onNewSession={() => void clearSession()}
              onDeleteSession={(id) => void deleteSession(id)}
              onSwitchWorkspace={(p) => void handleSwitchWorkspace(p)}
            />
          )}

          <ChatPane
            state={state}
            providers={providers}
            turns={turns}
            isRunning={isRunning}
            activeModelCall={activeModelCall}
            fontSize={uiPrefs.fontSize}
            onSendPrompt={sendPrompt}
            onUpdateSettings={updateSettings}
            onCompact={() => void compactNow()}
            onCancelRun={() => void cancelRun()}
            onSelectFile={(p) => void handleSelectFile(p)}
            onSwitchWorkspace={() => void handleSwitchWorkspace()}
            onFetchCallGraph={fetchCallGraph}
          />

          {diffPaneOpen && (
            <DiffPane
              activeTab={rightTab}
              onChangeTab={setRightTab}
              pendingDiff={pendingDiff}
              gitDiff={gitDiff}
              previewFile={previewFile}
              callGraph={callGraph}
              onRespondDiff={respondDiffApproval}
              onRefreshGitDiff={() => void fetchGitDiff()}
              onInspectCallGraph={(opts) => void handleInspectCallGraph(opts)}
              onSelectFile={(p) => void handleSelectFile(p)}
              defaultSplitView={uiPrefs.defaultSplitDiff}
              onClose={() => setDiffPaneOpen(false)}
            />
          )}
        </main>
      )}

      <CommandPalette
        open={paletteOpen}
        state={state}
        onClose={() => setPaletteOpen(false)}
        onRunCommand={(cmd) => void runSlashCommand(cmd)}
        onSelectFile={(p) => void handleSelectFile(p)}
        onLoadSession={(id) => void loadSession(id)}
        onTogglePlanMode={() =>
          void updateSettings({ plan_mode: !(state?.plan_mode ?? false) })
        }
        onToggleReviewer={() =>
          void updateSettings({ enable_reviewer: !(state?.enable_reviewer ?? false) })
        }
        onToggleDiffPane={() => setDiffPaneOpen((v) => !v)}
        onSwitchWorkspace={() => void handleSwitchWorkspace()}
        onOpenSettings={() => setSettingsOpen(true)}
        onCompact={() => void compactNow()}
        onUndo={() => void undoLast()}
      />

      <SettingsDrawer
        open={settingsOpen}
        state={state}
        providers={providers}
        uiPrefs={uiPrefs}
        recentWorkspaces={recentWorkspaces}
        onClose={() => setSettingsOpen(false)}
        onUpdateUiPrefs={handleUpdateUiPrefs}
        onSwitchWorkspace={(p) => void handleSwitchWorkspace(p)}
        onClearRecentWorkspaces={handleClearRecentWorkspaces}
        onUpdateSettings={updateSettings}
        onRefreshProviders={() => fetchProviders()}
        onSaveLocalUrls={saveLocalUrls}
        onSaveProviderKey={saveProviderKey}
        onAddCustomModel={addCustomModel}
        onRemoveCustomModel={removeCustomModel}
        onFetchDoctor={fetchDoctor}
        onFetchMcp={fetchMcp}
        onAddMcpServer={addMcpServer}
        onRemoveMcpServer={removeMcpServer}
        onSaveCustomCommand={saveCustomCommand}
        onDeleteCustomCommand={deleteCustomCommand}
      />

      {/* Browser-mode Folder Path Picker Modal */}
      {folderModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#020817]/75 p-4 backdrop-blur-xs"
          onClick={() => setFolderModalOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!folderPathDraft.trim()) return;
              await handleSwitchWorkspace(folderPathDraft.trim());
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-sky-400/20 bg-[#0B172D] p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-sky-50">Open Workspace Folder</h3>
            <p className="mt-1 text-xs text-slate-400">
              Enter a local folder path for the Poseidon backend to open.
            </p>
            <input
              type="text"
              autoFocus
              value={folderPathDraft}
              onChange={(e) => setFolderPathDraft(e.target.value)}
              placeholder="C:\Users\...\my-project"
              className="mt-3 w-full rounded-lg border border-sky-400/20 bg-[#060D1A] px-3 py-2 font-mono text-xs text-sky-50 focus:border-sky-400/60 focus:outline-none"
            />
            {folderError && (
              <div className="mt-2 text-xs text-rose-400">{folderError}</div>
            )}
            <div className="mt-4 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="rounded-lg border border-sky-400/15 px-3 py-1.5 text-slate-300 hover:bg-sky-400/10 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-b from-sky-400 to-blue-600 px-3 py-1.5 font-semibold text-white shadow-sm hover:from-sky-300 hover:to-blue-500"
              >
                Open Folder
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
