import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChatPane } from "../components/ChatPane";
import { CommandPalette } from "../components/CommandPalette";
import { DiffPane } from "../components/DiffPane";
import { SettingsDrawer } from "../components/SettingsDrawer";
import { Sidebar } from "../components/Sidebar";
import { TitleBar } from "../components/TitleBar";
import { WorkspaceLauncher } from "../components/WorkspaceLauncher";
import type { PoseidonState } from "../types/poseidon";
import { parseUnifiedDiff, tokenizeCodeLine } from "../utils/diffParser";
import { buildFileTree } from "../utils/fileTree";

const MOCK_STATE: PoseidonState = {
  app_name: "Poseidon-CLI",
  version: "0.1.0",
  workspace: "C:/repo/Poseidon-CLI",
  workspace_folder: "Poseidon-CLI",
  model: "lmstudio:qwen4-35b-a3b",
  mode: "agent",
  recommended_models: [{ id: "lmstudio:qwen4-35b-a3b", notes: "Local", custom: true }],
  custom_models: ["lmstudio:qwen4-35b-a3b"],
  plan_mode: false,
  auto_approve: false,
  enable_reviewer: false,
  max_calls: 8,
  test_timeout: 15,
  sandbox_image: "poseidon-sandbox:dev",
  web_tools_enabled: true,
  goal_max_iterations: 5,
  auto_close_seconds: 8,
  ollama_base_url: "http://localhost:11434/v1",
  lmstudio_base_url: "http://127.0.0.1:8080/v1",
  local_ai_base_url: "",
  mcp_server_count: 0,
  session_id: "sess-1",
  memory_sources: ["POSEIDON.md"],
  files: ["src/poseidon/core/agent.py", "README.md", "src/poseidon/web/server.py"],
  sessions: [],
  checkpoints: [],
  context_chars: 100,
  message_count: 2,
  session_stats: {
    turns: 1,
    prompt_tokens: 100,
    completion_tokens: 50,
    reasoning_tokens: 0,
    total_tokens: 150,
    cost_usd: 0,
    tokens_masked: 0,
  },
  custom_commands: [],
  slash_commands: [
    { name: "/plan", usage: "/plan", desc: "Toggle read-only Plan Mode" },
    { name: "/reviewer", usage: "/reviewer [on|off]", desc: "Toggle opt-in reviewer" },
  ],
};

describe("diffParser & fileTree utilities", () => {
  it("parses unified diff into side-by-side rows with accurate counts", () => {
    const sample = [
      "--- a/src/app.py",
      "+++ b/src/app.py",
      "@@ -1,3 +1,3 @@",
      " def greet():",
      "-    return 'old'",
      "+    return 'new'",
      "     pass",
    ].join("\n");

    const parsed = parseUnifiedDiff(sample);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].filePath).toBe("src/app.py");
    expect(parsed[0].added).toBe(1);
    expect(parsed[0].removed).toBe(1);
    const changeRow = parsed[0].rows.find((r) => r.kind === "change");
    expect(changeRow?.oldText).toContain("old");
    expect(changeRow?.newText).toContain("new");
  });

  it("tokenizes Python keywords, strings, and comments", () => {
    const tokens = tokenizeCodeLine("def foo(): # ok");
    expect(tokens.some((t) => t.text === "def" && t.cls.includes("cyan"))).toBe(true);
    expect(tokens.some((t) => t.text.includes("# ok") && t.cls.includes("italic"))).toBe(true);
  });

  it("builds a directory-first sorted file tree", () => {
    const tree = buildFileTree(["README.md", "src/poseidon/core/agent.py", "src/poseidon/web/server.py"]);
    expect(tree[0].name).toBe("src");
    expect(tree[0].isDir).toBe(true);
    expect(tree[1].name).toBe("README.md");
    expect(tree[1].isDir).toBe(false);
  });
});

describe("Desktop UI components", () => {
  it("renders TitleBar status pills for MyQwenEngine, Plan Mode, and Reviewer", () => {
    const onTogglePlan = vi.fn();
    const onToggleReviewer = vi.fn();

    render(
      <TitleBar
        state={MOCK_STATE}
        providers={{
          keys: {},
          local: {
            lmstudio: {
              base_url: "http://127.0.0.1:8080/v1",
              reachable: true,
              models: ["lmstudio:qwen4-35b-a3b"],
            },
          },
          presets: [],
          ollama_base_url: "http://localhost:11434/v1",
          lmstudio_base_url: "http://127.0.0.1:8080/v1",
          local_ai_base_url: "",
        }}
        connected={true}
        sidebarOpen={true}
        diffPaneOpen={false}
        hasPendingDiff={false}
        onToggleSidebar={vi.fn()}
        onToggleDiffPane={vi.fn()}
        onOpenPalette={vi.fn()}
        onOpenSettings={vi.fn()}
        onSwitchWorkspace={vi.fn()}
        onTogglePlanMode={onTogglePlan}
        onToggleReviewer={onToggleReviewer}
      />
    );

    expect(screen.getByText(/MyQwenEngine · Qwen4-35B-A3B/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Plan Mode: OFF/));
    expect(onTogglePlan).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText(/Reviewer: Opt-in/));
    expect(onToggleReviewer).toHaveBeenCalledTimes(1);
  });

  it("renders DiffPane side-by-side approval banner and handles Approve/Reject", () => {
    const onRespond = vi.fn();
    render(
      <DiffPane
        activeTab="diff"
        onChangeTab={vi.fn()}
        pendingDiff={{
          approval_id: "appr-42",
          diff: "--- a/a.py\n+++ b/a.py\n@@ -1,1 +1,1 @@\n-x = 1\n+x = 2\n",
        }}
        gitDiff={null}
        previewFile={null}
        callGraph={null}
        onRespondDiff={onRespond}
        onRefreshGitDiff={vi.fn()}
        onInspectCallGraph={vi.fn()}
        onSelectFile={vi.fn()}
      />
    );

    expect(screen.getByText(/Patch Approval Required/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Approve"));
    expect(onRespond).toHaveBeenCalledWith("appr-42", true);
  });

  it("filters and invokes actions in Ctrl+K CommandPalette", () => {
    const onToggleReviewer = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        open={true}
        state={MOCK_STATE}
        onClose={onClose}
        onRunCommand={vi.fn()}
        onSelectFile={vi.fn()}
        onLoadSession={vi.fn()}
        onTogglePlanMode={vi.fn()}
        onToggleReviewer={onToggleReviewer}
        onToggleDiffPane={vi.fn()}
        onSwitchWorkspace={vi.fn()}
        onOpenSettings={vi.fn()}
        onCompact={vi.fn()}
        onUndo={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/Type a command/);
    fireEvent.change(input, { target: { value: "Opt-In Reviewer" } });
    fireEvent.click(screen.getByText(/Toggle Opt-In Reviewer/));
    expect(onToggleReviewer).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("exposes Open folder button in Sidebar and invokes workspace picker", () => {
    const onSwitchWorkspace = vi.fn();
    render(
      <Sidebar
        state={MOCK_STATE}
        selectedFile={null}
        recentWorkspaces={["C:/repo/Poseidon-CLI", "C:/repo/other-app"]}
        onSelectFile={vi.fn()}
        onLoadSession={vi.fn()}
        onNewSession={vi.fn()}
        onDeleteSession={vi.fn()}
        onSwitchWorkspace={onSwitchWorkspace}
      />
    );

    fireEvent.click(screen.getByText(/Open folder/));
    expect(onSwitchWorkspace).toHaveBeenCalledTimes(1);
  });

  it("shows discovered local models, ocean gauge, @file autocomplete, and Stop button in ChatPane", () => {
    const onUpdateSettings = vi.fn().mockResolvedValue(MOCK_STATE);
    const onCompact = vi.fn();
    const onCancelRun = vi.fn();
    const { rerender } = render(
      <ChatPane
        state={{
          ...MOCK_STATE,
          custom_models: [],
          reasoning_effort: "off",
          context_tokens_est: 8000,
          context_limit_tokens: 32000,
        }}
        providers={{
          keys: {},
          local: {
            lmstudio: {
              base_url: "http://127.0.0.1:8080/v1",
              reachable: true,
              models: ["lmstudio:qwen4-35b-a3b"],
            },
          },
          presets: [],
          ollama_base_url: "http://localhost:11434/v1",
          lmstudio_base_url: "http://127.0.0.1:8080/v1",
          local_ai_base_url: "",
        }}
        turns={[]}
        isRunning={false}
        activeModelCall={null}
        onSendPrompt={vi.fn()}
        onUpdateSettings={onUpdateSettings}
        onCompact={onCompact}
        onCancelRun={onCancelRun}
        onSelectFile={vi.fn()}
        onSwitchWorkspace={vi.fn()}
        onFetchCallGraph={vi.fn()}
      />
    );

    const modelSelect = screen.getByLabelText("Active Model");
    expect(modelSelect).toHaveTextContent(/lmstudio:qwen4-35b-a3b \(MyQwenEngine\)/);
    const thinkSelect = screen.getByLabelText("Thinking Effort");
    fireEvent.change(thinkSelect, { target: { value: "high" } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ reasoning_effort: "high" });

    // Agent <-> Chat light switch toggles pure chat mode
    const modeSwitch = screen.getByRole("switch", { name: /Toggle Agent or Chat mode/i });
    fireEvent.click(modeSwitch);
    expect(onUpdateSettings).toHaveBeenCalledWith({ mode: "chat" });

    // Ocean gauge shows 25% (8000/32000); clicking opens usage popover first, then Compact button triggers compact
    const gauge = screen.getByLabelText(/Context window 25%/);
    fireEvent.click(gauge);
    expect(onCompact).not.toHaveBeenCalled();
    expect(screen.getByText("Context Window")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Compact Context"));
    expect(onCompact).toHaveBeenCalledTimes(1);

    // Typing @agent opens @file mention autocomplete
    const textarea = screen.getByPlaceholderText(/Ask Poseidon/);
    fireEvent.change(textarea, { target: { value: "inspect @agent", selectionStart: 14 } });
    fireEvent.click(screen.getByText("src/poseidon/core/agent.py"));
    expect((textarea as HTMLTextAreaElement).value).toBe("inspect @src/poseidon/core/agent.py ");

    // While running, composer shows Stop button wired to cancelRun
    rerender(
      <ChatPane
        state={MOCK_STATE}
        providers={null}
        turns={[]}
        isRunning={true}
        activeModelCall={{ callIndex: 2, maxCalls: 50, model: "lmstudio:qwen4-35b-a3b" }}
        onSendPrompt={vi.fn()}
        onUpdateSettings={onUpdateSettings}
        onCompact={onCompact}
        onCancelRun={onCancelRun}
        onSelectFile={vi.fn()}
        onSwitchWorkspace={vi.fn()}
        onFetchCallGraph={vi.fn()}
      />
    );
    fireEvent.click(screen.getByLabelText("Stop"));
    expect(onCancelRun).toHaveBeenCalledTimes(1);
  });

  it("renders tabbed SettingsDrawer with Workspace and Diagnostics tabs", async () => {
    const onSwitchWorkspace = vi.fn();
    render(
      <SettingsDrawer
        open={true}
        state={MOCK_STATE}
        providers={null}
        uiPrefs={{ fontSize: "default", defaultSplitDiff: true, autoOpenDiff: true }}
        recentWorkspaces={["C:/repo/Poseidon-CLI"]}
        onClose={vi.fn()}
        onUpdateUiPrefs={vi.fn()}
        onSwitchWorkspace={onSwitchWorkspace}
        onClearRecentWorkspaces={vi.fn()}
        onUpdateSettings={vi.fn().mockResolvedValue(MOCK_STATE)}
        onRefreshProviders={vi.fn().mockResolvedValue(null)}
        onSaveLocalUrls={vi.fn().mockResolvedValue(null)}
        onSaveProviderKey={vi.fn().mockResolvedValue({ ok: true })}
        onAddCustomModel={vi.fn().mockResolvedValue({ ok: true })}
        onRemoveCustomModel={vi.fn().mockResolvedValue(undefined)}
        onFetchDoctor={vi.fn().mockResolvedValue([
          {
            name: "Docker Daemon",
            ok: false,
            status: "ERROR",
            detail: "Cannot reach Docker socket",
          },
        ])}
        onFetchMcp={vi.fn().mockResolvedValue({ servers: [], warnings: [] })}
        onAddMcpServer={vi.fn().mockResolvedValue({ ok: true })}
        onRemoveMcpServer={vi.fn().mockResolvedValue(undefined)}
        onSaveCustomCommand={vi.fn().mockResolvedValue({ ok: true })}
        onDeleteCustomCommand={vi.fn().mockResolvedValue(undefined)}
      />
    );

    fireEvent.click(screen.getByText("Workspace"));
    fireEvent.click(screen.getByText(/Choose Folder/));
    expect(onSwitchWorkspace).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Tools & Doctor"));
    expect(await screen.findByText(/Docker Desktop is not running/)).toBeInTheDocument();
  });

  it("renders WorkspaceLauncher with Open Folder, Recent Workspaces, and Scratchpad options", () => {
    const onPick = vi.fn();
    const onRecent = vi.fn();
    const onScratch = vi.fn();

    render(
      <WorkspaceLauncher
        recentWorkspaces={["C:/Projects/demo-app"]}
        onPickFolder={onPick}
        onSelectRecent={onRecent}
        onContinueScratchpad={onScratch}
      />
    );

    fireEvent.click(screen.getByText(/Open Project Folder/));
    expect(onPick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("demo-app"));
    expect(onRecent).toHaveBeenCalledWith("C:/Projects/demo-app");

    fireEvent.click(screen.getByText(/Start Pure Chat Mode/));
    expect(onScratch).toHaveBeenCalledTimes(1);
  });
});
