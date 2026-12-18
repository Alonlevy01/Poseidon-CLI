import { FolderOpen, History, Sparkles } from "lucide-react";
import poseidonLogo from "../assets/poseidon-logo.png";

interface WorkspaceLauncherProps {
  recentWorkspaces: string[];
  onPickFolder: () => void;
  onSelectRecent: (path: string) => void;
  onContinueScratchpad: () => void;
}

function folderName(p: string): string {
  const parts = p.replace(/\\/g, "/").replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] || p;
}

export function WorkspaceLauncher({
  recentWorkspaces,
  onPickFolder,
  onSelectRecent,
  onContinueScratchpad,
}: WorkspaceLauncherProps) {
  return (
    <div className="poseidon-ocean-canvas flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-sky-400/20 bg-[#0B172E]/95 p-6 shadow-[0_24px_60px_rgba(2,8,23,0.75),0_0_40px_rgba(14,165,233,0.12)]">
        <div className="flex items-center gap-3">
          <img
            src={poseidonLogo}
            alt="Poseidon"
            className="h-10 w-10 rounded-xl border border-sky-400/25 shadow-[0_0_16px_rgba(56,189,248,0.2)]"
          />
          <div>
            <h1 className="text-base font-semibold tracking-tight text-sky-50">
              Open a Workspace
            </h1>
            <p className="text-xs text-slate-400">
              Choose a project folder for Poseidon to read, search, and edit.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onPickFolder}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_20px_rgba(14,165,233,0.3)] transition hover:from-sky-300 hover:to-blue-500"
        >
          <FolderOpen className="h-4 w-4" />
          <span>Open Project Folder...</span>
        </button>

        {recentWorkspaces.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider text-sky-300/70">
              <History className="h-3 w-3" />
              <span>Recent Workspaces</span>
            </div>
            <div className="max-h-44 space-y-1 overflow-y-auto">
              {recentWorkspaces.map((ws) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => onSelectRecent(ws)}
                  className="flex w-full flex-col rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2 text-left transition hover:border-sky-400/35 hover:bg-[#102140]"
                >
                  <span className="truncate text-xs font-medium text-sky-100">
                    {folderName(ws)}
                  </span>
                  <span className="truncate font-mono text-[10.5px] text-slate-400">
                    {ws}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 border-t border-sky-400/[0.12] pt-4 text-center">
          <button
            type="button"
            onClick={onContinueScratchpad}
            className="inline-flex items-center gap-1.5 text-xs text-sky-300/80 transition hover:text-sky-200"
          >
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            <span>Start Pure Chat Mode (No Folder Access)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
