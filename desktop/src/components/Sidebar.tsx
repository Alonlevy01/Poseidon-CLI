import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  History,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { PoseidonState } from "../types/poseidon";
import { buildFileTree, type FileTreeNode } from "../utils/fileTree";

interface SidebarProps {
  state: PoseidonState | null;
  selectedFile: string | null;
  recentWorkspaces: string[];
  onSelectFile: (relPath: string) => void;
  onLoadSession: (sessionId: string) => void;
  onNewSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  onSwitchWorkspace: (path?: string) => void;
}

function fileExtDot(name: string): string {
  if (name.endsWith(".py")) return "bg-amber-400/80";
  if (name.endsWith(".ts") || name.endsWith(".tsx")) return "bg-cyan-400/80";
  if (name.endsWith(".rs")) return "bg-orange-400/80";
  if (name.endsWith(".json") || name.endsWith(".toml")) return "bg-emerald-400/70";
  return "bg-zinc-600";
}

function folderBaseName(fullPath: string): string {
  const parts = fullPath.replace(/\\/g, "/").replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] || fullPath;
}

function TreeBranch({
  node,
  depth,
  selectedFile,
  expandedDirs,
  onToggleDir,
  onSelectFile,
}: {
  node: FileTreeNode;
  depth: number;
  selectedFile: string | null;
  expandedDirs: Record<string, boolean>;
  onToggleDir: (path: string) => void;
  onSelectFile: (path: string) => void;
}) {
  const isOpen = !!expandedDirs[node.path];
  const isSelected = selectedFile === node.path;

  if (node.isDir) {
    return (
      <div>
        <button
          type="button"
          onClick={() => onToggleDir(node.path)}
          style={{ paddingLeft: `${depth * 11 + 8}px` }}
          className="flex w-full items-center gap-1.5 rounded-md py-[5px] pr-2 text-left text-[12px] text-slate-300 transition hover:bg-sky-400/[0.08] hover:text-sky-100"
        >
          {isOpen ? (
            <ChevronDown className="h-3 w-3 shrink-0 text-sky-400/60" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 text-sky-400/60" />
          )}
          {isOpen ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-sky-400/70" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {isOpen &&
          node.children.map((child) => (
            <TreeBranch
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedFile={selectedFile}
              expandedDirs={expandedDirs}
              onToggleDir={onToggleDir}
              onSelectFile={onSelectFile}
            />
          ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 11 + 22}px` }}
      className={`group flex w-full items-center justify-between gap-2 rounded-md py-[5px] pr-2 text-left text-[12px] transition ${
        isSelected
          ? "bg-sky-500/[0.18] text-sky-100 ring-1 ring-inset ring-sky-400/25"
          : "text-slate-300/90 hover:bg-sky-400/[0.08] hover:text-sky-100"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${fileExtDot(node.name)}`} />
        <span className="truncate font-mono text-[11.5px]">{node.name}</span>
      </span>
      <FileText className="h-3 w-3 shrink-0 text-sky-400/60 opacity-0 group-hover:opacity-100" />
    </button>
  );
}

export function Sidebar({
  state,
  selectedFile,
  recentWorkspaces,
  onSelectFile,
  onLoadSession,
  onNewSession,
  onDeleteSession,
  onSwitchWorkspace,
}: SidebarProps) {
  const [section, setSection] = useState<"sessions" | "files">("sessions");
  const [fileQuery, setFileQuery] = useState("");
  const [recentOpen, setRecentOpen] = useState(false);
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({
    src: true,
    "src/poseidon": true,
    "src/poseidon/core": true,
  });

  const filteredFiles = useMemo(() => {
    const all = state?.files || [];
    const q = fileQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((f) => f.toLowerCase().includes(q));
  }, [state?.files, fileQuery]);

  const tree = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: !prev[dirPath] }));
  };

  const otherWorkspaces = recentWorkspaces.filter(
    (p) => p.toLowerCase() !== (state?.workspace || "").toLowerCase()
  );

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-sky-400/[0.14] bg-[#091326]">
      {/* Primary Actions: New Session + Choose Folder */}
      <div className="space-y-1.5 p-2.5 pb-2">
        <button
          type="button"
          onClick={onNewSession}
          className="flex w-full items-center justify-between rounded-lg border border-sky-400/25 bg-sky-500/[0.12] px-3 py-1.5 text-xs font-medium text-sky-100 transition hover:border-sky-400/45 hover:bg-sky-500/[0.2]"
        >
          <span className="flex items-center gap-2">
            <Plus className="h-3.5 w-3.5 text-sky-300" />
            <span>New session</span>
          </span>
          <span className="font-mono text-[10px] text-sky-300/70">/clear</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSwitchWorkspace()}
            title={state?.workspace || "Choose Workspace Folder"}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-sky-400/[0.14] bg-[#060E1F] px-2.5 py-1.5 text-left text-[11.5px] text-slate-200 transition hover:border-sky-400/35 hover:bg-[#0B1933] hover:text-white"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
            <span className="truncate">Open folder...</span>
          </button>
          {otherWorkspaces.length > 0 && (
            <button
              type="button"
              onClick={() => setRecentOpen((v) => !v)}
              title="Recent workspaces"
              className="rounded-lg border border-sky-400/[0.14] bg-[#060E1F] p-1.5 text-sky-300/70 transition hover:border-sky-400/35 hover:text-sky-100"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition ${recentOpen ? "rotate-180" : ""}`}
              />
            </button>
          )}
        </div>

        {recentOpen && otherWorkspaces.length > 0 && (
          <div className="rounded-lg border border-sky-400/[0.16] bg-[#060E1F] p-1">
            <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-sky-300/60">
              Recent Folders
            </div>
            {otherWorkspaces.slice(0, 5).map((wsPath) => (
              <button
                key={wsPath}
                type="button"
                onClick={() => {
                  setRecentOpen(false);
                  onSwitchWorkspace(wsPath);
                }}
                title={wsPath}
                className="flex w-full flex-col rounded px-2 py-1 text-left transition hover:bg-sky-400/[0.1]"
              >
                <span className="truncate text-[11.5px] font-medium text-sky-100">
                  {folderBaseName(wsPath)}
                </span>
                <span className="truncate font-mono text-[10px] text-slate-400">
                  {wsPath}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Segmented Switch: Sessions / Files */}
      <div className="px-2.5 pb-2">
        <div className="grid grid-cols-2 rounded-lg border border-sky-400/[0.14] bg-[#060E1F] p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setSection("sessions")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1 transition ${
              section === "sessions"
                ? "bg-sky-500/[0.2] text-sky-100 ring-1 ring-inset ring-sky-400/25 shadow-xs"
                : "text-slate-400 hover:text-sky-100"
            }`}
          >
            <History className="h-3 w-3" />
            <span>Sessions</span>
          </button>
          <button
            type="button"
            onClick={() => setSection("files")}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1 transition ${
              section === "files"
                ? "bg-sky-500/[0.2] text-sky-100 ring-1 ring-inset ring-sky-400/25 shadow-xs"
                : "text-slate-400 hover:text-sky-100"
            }`}
          >
            <FolderTree className="h-3 w-3" />
            <span>Files</span>
            <span className="font-mono text-[10px] text-sky-300/75">
              {state?.files?.length ?? 0}
            </span>
          </button>
        </div>
      </div>

      {/* Active Sidebar View */}
      {section === "sessions" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <div className="px-1.5 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-sky-300/55">
            Recent Threads
          </div>
          <div className="space-y-0.5">
            {state?.sessions?.length ? (
              state.sessions.map((sess) => {
                const active = state.session_id === sess.session_id;
                return (
                  <div
                    key={sess.session_id}
                    className={`group flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition ${
                      active
                        ? "bg-sky-500/[0.18] text-sky-50 ring-1 ring-inset ring-sky-400/25"
                        : "text-slate-300 hover:bg-sky-400/[0.08] hover:text-sky-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onLoadSession(sess.session_id)}
                      className="min-w-0 flex-1 text-left"
                      title={`${sess.session_id} · ${sess.model}`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            active ? "bg-sky-400" : "bg-transparent"
                          }`}
                        />
                        <span className="truncate font-medium">
                          {sess.title || sess.session_id}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-3.5 text-[10.5px] text-slate-400">
                        {sess.message_count} messages
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(sess.session_id)}
                      title="Delete session"
                      className="ml-1 hidden rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 group-hover:block"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="px-2 py-6 text-center text-[11px] text-slate-500">
                No saved sessions yet.
              </div>
            )}
          </div>
        </div>
      ) : state?.mode === "chat" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 text-center">
          <FolderOpen className="mb-2 h-6 w-6 text-sky-400/50" />
          <div className="text-xs font-medium text-sky-100">Chat Mode (No Folder)</div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Workspace files and code tools are disabled. Attach a folder to inspect or edit code.
          </p>
          <button
            type="button"
            onClick={() => onSwitchWorkspace()}
            className="mt-3 rounded-lg border border-sky-400/25 bg-sky-500/[0.12] px-3 py-1.5 text-[11.5px] text-sky-100 hover:bg-sky-500/[0.2]"
          >
            Open folder...
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-sky-400/60" />
            <input
              type="text"
              value={fileQuery}
              onChange={(e) => setFileQuery(e.target.value)}
              placeholder="Filter workspace files..."
              className="w-full rounded-md border border-sky-400/[0.15] bg-[#060E1F] py-1 pl-7 pr-2 text-[11.5px] text-sky-50 placeholder:text-slate-500 focus:border-sky-400/45 focus:outline-none"
            />
          </div>

          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5">
            {tree.map((node) => (
              <TreeBranch
                key={node.path}
                node={node}
                depth={0}
                selectedFile={selectedFile}
                expandedDirs={
                  fileQuery.trim()
                    ? Object.fromEntries(
                        filteredFiles.map((f) => [f.split("/").slice(0, -1).join("/"), true])
                      )
                    : expandedDirs
                }
                onToggleDir={toggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        </div>
      )}

      {/* Minimal Bottom Session Telemetry */}
      <div className="flex items-center justify-between border-t border-sky-400/[0.12] px-3 py-2 font-mono text-[10.5px] text-sky-300/60">
        <span>{state?.session_stats?.turns ?? 0} turns</span>
        <span>
          {(state?.session_stats?.total_tokens ?? 0).toLocaleString()} tok
        </span>
      </div>
    </aside>
  );
}
