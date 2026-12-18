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
    <div className="flex flex-1 items-center justify-center bg-[#09090B] p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0F0F13] p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <img
            src={poseidonLogo}
            alt="Poseidon"
            className="h-10 w-10 rounded-xl border border-white/[0.08]"
          />
          <div>
            <h1 className="text-base font-semibold tracking-tight text-zinc-100">
              Open a Workspace
            </h1>
            <p className="text-xs text-zinc-500">
              Choose a project folder for Poseidon to read, search, and edit.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onPickFolder}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-white"
        >
          <FolderOpen className="h-4 w-4" />
          <span>Open Project Folder...</span>
        </button>

        {recentWorkspaces.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider text-zinc-500">
              <History className="h-3 w-3" />
              <span>Recent Workspaces</span>
            </div>
            <div className="max-h-44 space-y-1 overflow-y-auto">
              {recentWorkspaces.map((ws) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => onSelectRecent(ws)}
                  className="flex w-full flex-col rounded-lg border border-white/[0.06] bg-[#09090B] px-3 py-2 text-left transition hover:border-white/[0.15] hover:bg-[#14141A]"
                >
                  <span className="truncate text-xs font-medium text-zinc-200">
                    {folderName(ws)}
                  </span>
                  <span className="truncate font-mono text-[10.5px] text-zinc-500">
                    {ws}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 border-t border-white/[0.06] pt-4 text-center">
          <button
            type="button"
            onClick={onContinueScratchpad}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-cyan-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Start Pure Chat Mode (No Folder Access)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
