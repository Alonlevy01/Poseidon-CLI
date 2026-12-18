import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  FolderOpen,
  Info,
  KeyRound,
  Plus,
  RefreshCw,
  Server,
  SlidersHorizontal,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  DoctorCheck,
  McpServerItem,
  PoseidonState,
  ProvidersPayload,
} from "../types/poseidon";
import { buildModelOptions } from "../utils/models";

export interface DesktopUiPrefs {
  fontSize: "compact" | "default" | "large";
  defaultSplitDiff: boolean;
  autoOpenDiff: boolean;
}

type SettingsTab = "engine" | "agent" | "workspace" | "diagnostics";

interface SettingsDrawerProps {
  open: boolean;
  state: PoseidonState | null;
  providers: ProvidersPayload | null;
  uiPrefs: DesktopUiPrefs;
  recentWorkspaces: string[];
  onClose: () => void;
  onUpdateUiPrefs: (patch: Partial<DesktopUiPrefs>) => void;
  onSwitchWorkspace: (path?: string) => void;
  onClearRecentWorkspaces: () => void;
  onUpdateSettings: (patch: Record<string, unknown>) => Promise<PoseidonState | null>;
  onRefreshProviders: () => Promise<ProvidersPayload | null>;
  onSaveLocalUrls: (urls: {
    ollama_base_url: string;
    lmstudio_base_url: string;
    local_ai_base_url: string;
  }) => Promise<unknown>;
  onSaveProviderKey: (
    provider: string,
    action: "set" | "clear",
    apiKey?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddCustomModel: (
    modelId: string,
    activate?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemoveCustomModel: (modelId: string) => Promise<void>;
  onFetchDoctor: () => Promise<DoctorCheck[]>;
  onFetchMcp: () => Promise<{ servers: McpServerItem[]; warnings: string[] }>;
  onAddMcpServer: (payload: {
    name: string;
    transport: "stdio" | "http" | "sse";
    command?: string;
    args?: string;
    url?: string;
    headers?: Record<string, string>;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRemoveMcpServer: (name: string) => Promise<void>;
  onSaveCustomCommand: (payload: {
    name: string;
    description: string;
    template: string;
    scope: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteCustomCommand: (name: string, scope: string) => Promise<void>;
}

export function SettingsDrawer({
  open,
  state,
  providers,
  uiPrefs,
  recentWorkspaces,
  onClose,
  onUpdateUiPrefs,
  onSwitchWorkspace,
  onClearRecentWorkspaces,
  onUpdateSettings,
  onRefreshProviders,
  onSaveLocalUrls,
  onSaveProviderKey,
  onAddCustomModel,
  onRemoveCustomModel,
  onFetchDoctor,
  onFetchMcp,
  onAddMcpServer,
  onRemoveMcpServer,
  onSaveCustomCommand,
  onDeleteCustomCommand,
}: SettingsDrawerProps) {
  const [tab, setTab] = useState<SettingsTab>("engine");
  const [doctorChecks, setDoctorChecks] = useState<DoctorCheck[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(false);

  // Local URL form state
  const [lmUrl, setLmUrl] = useState("");
  const [ollamaUrl, setOllamaUrl] = useState("");
  const [localUrl, setLocalUrl] = useState("");
  const [newModelId, setNewModelId] = useState("");
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [sandboxImageDraft, setSandboxImageDraft] = useState("");

  // MCP add form
  const [mcpTransport, setMcpTransport] = useState<"stdio" | "http" | "sse">("stdio");
  const [mcpName, setMcpName] = useState("");
  const [mcpCommand, setMcpCommand] = useState("");
  const [mcpArgs, setMcpArgs] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpAuthHeader, setMcpAuthHeader] = useState("");

  // Custom command add form
  const [cmdName, setCmdName] = useState("");
  const [cmdDesc, setCmdDesc] = useState("");
  const [cmdTemplate, setCmdTemplate] = useState("");
  const [cmdScope, setCmdScope] = useState("global");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const modelOptions = useMemo(
    () => buildModelOptions(state, providers),
    [state, providers]
  );

  useEffect(() => {
    if (!open || !state) return;
    setLmUrl(state.lmstudio_base_url || "http://127.0.0.1:8080/v1");
    setOllamaUrl(state.ollama_base_url || "http://localhost:11434/v1");
    setLocalUrl(state.local_ai_base_url || "");
    setSandboxImageDraft(state.sandbox_image || "poseidon-sandbox:dev");
  }, [open, state]);

  const refreshDiagnostics = async () => {
    setLoadingExtra(true);
    try {
      const [, checks, mcp] = await Promise.all([
        onRefreshProviders(),
        onFetchDoctor(),
        onFetchMcp(),
      ]);
      setDoctorChecks(checks);
      setMcpServers(mcp.servers || []);
    } finally {
      setLoadingExtra(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void refreshDiagnostics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || !state) return null;

  const showNotice = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#020817]/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-sky-400/[0.16] bg-[#091326] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sky-400/[0.14] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Settings</h2>
            <p className="font-mono text-[10.5px] text-zinc-500">
              .poseidon/settings.json
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-4 gap-1 border-b border-sky-400/[0.14] bg-[#060E1F] px-3 py-2 text-[11px] font-medium">
          {[
            { id: "engine", label: "Engine", icon: Cpu },
            { id: "agent", label: "Agent", icon: SlidersHorizontal },
            { id: "workspace", label: "Workspace", icon: FolderOpen },
            { id: "diagnostics", label: "Tools & Doctor", icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as SettingsTab)}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 transition ${
                  active
                    ? "bg-[#13284D] text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="border-b border-cyan-500/20 bg-cyan-500/10 px-5 py-1.5 text-[11.5px] text-cyan-200">
            {statusMsg}
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* TAB 1: ENGINE, MODELS & KEYS */}
          {tab === "engine" && (
            <>
              <section className="space-y-3 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-200">Active Model</span>
                  <button
                    type="button"
                    onClick={() => void onRefreshProviders()}
                    className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Probe Local</span>
                  </button>
                </div>

                <select
                  value={state.model}
                  onChange={(e) => void onUpdateSettings({ model: e.target.value })}
                  className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2.5 py-1.5 font-mono text-xs text-zinc-100 focus:border-sky-400/[0.4] focus:outline-none"
                >
                  {modelOptions.localOnline.length > 0 && (
                    <optgroup label="Local (Online)">
                      {modelOptions.localOnline.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {modelOptions.customSaved.length > 0 && (
                    <optgroup label="Saved Custom">
                      {modelOptions.customSaved.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {modelOptions.cloudRecommended.length > 0 && (
                    <optgroup label="Cloud Recommended">
                      {modelOptions.cloudRecommended.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>

                {/* Add custom model slug */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newModelId.trim()) return;
                    const res = await onAddCustomModel(newModelId.trim(), true);
                    if (res.ok) {
                      setNewModelId("");
                      showNotice("Custom model added and activated.");
                    } else if (res.error) {
                      showNotice(res.error);
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={newModelId}
                    onChange={(e) => setNewModelId(e.target.value)}
                    placeholder="Add model (lmstudio:..., ollama:..., provider/slug)"
                    className="flex-1 rounded-lg border border-sky-400/[0.16] bg-[#060E1F] px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200 placeholder:text-zinc-600 focus:border-sky-400/[0.4] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-sky-400/[0.2] bg-[#13284D] px-2.5 py-1.5 text-zinc-200 hover:bg-[#183361]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>

                {state.custom_models.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {state.custom_models.map((mid) => (
                      <span
                        key={mid}
                        className="flex items-center gap-1 rounded-md border border-sky-400/[0.14] bg-[#060E1F] px-2 py-0.5 font-mono text-[10.5px] text-zinc-300"
                      >
                        <button
                          type="button"
                          onClick={() => void onUpdateSettings({ model: mid })}
                          className="hover:text-cyan-300"
                        >
                          {mid}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveCustomModel(mid)}
                          className="text-zinc-600 hover:text-rose-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Local AI Endpoints */}
              <section className="space-y-3 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="font-medium text-zinc-200">
                  Local AI Endpoints (MyQwenEngine / Ollama)
                </div>

                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-500">
                      MyQwenEngine / LM Studio Base URL
                    </span>
                    <input
                      type="text"
                      value={lmUrl}
                      onChange={(e) => setLmUrl(e.target.value)}
                      className="w-full rounded-lg border border-sky-400/[0.16] bg-[#060E1F] px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-500">Ollama Base URL</span>
                    <input
                      type="text"
                      value={ollamaUrl}
                      onChange={(e) => setOllamaUrl(e.target.value)}
                      className="w-full rounded-lg border border-sky-400/[0.16] bg-[#060E1F] px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-500">
                      Generic Local AI URL (optional, `local:` prefix)
                    </span>
                    <input
                      type="text"
                      value={localUrl}
                      onChange={(e) => setLocalUrl(e.target.value)}
                      placeholder="http://127.0.0.1:8080/v1"
                      className="w-full rounded-lg border border-sky-400/[0.16] bg-[#060E1F] px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200 placeholder:text-zinc-600"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await onSaveLocalUrls({
                      lmstudio_base_url: lmUrl,
                      ollama_base_url: ollamaUrl,
                      local_ai_base_url: localUrl,
                    });
                    showNotice("Local AI URLs saved & probed.");
                  }}
                  className="rounded-lg border border-sky-400/[0.2] bg-[#13284D] px-3 py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:bg-[#1B386B]"
                >
                  Save &amp; Probe Endpoints
                </button>

                {providers?.local && (
                  <div className="space-y-1.5 pt-1">
                    {Object.entries(providers.local).map(([name, info]) => (
                      <div
                        key={name}
                        className="rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-medium text-zinc-200">
                              {name === "lmstudio" && info.base_url.includes("8080")
                                ? "MyQwenEngine"
                                : name}
                            </div>
                            <div className="font-mono text-[10.5px] text-zinc-500">
                              {info.base_url}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                              info.reachable
                                ? "bg-emerald-500/12 text-emerald-300"
                                : "bg-white/[0.05] text-zinc-500"
                            }`}
                          >
                            {info.reachable ? `online (${info.models.length})` : "offline"}
                          </span>
                        </div>
                        {info.models.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {info.models.map((mid) => (
                              <button
                                key={mid}
                                type="button"
                                onClick={async () => {
                                  await onAddCustomModel(mid, true);
                                  showNotice(`Activated ${mid}`);
                                }}
                                className="rounded border border-sky-400/[0.16] bg-[#0D1C38] px-2 py-0.5 font-mono text-[10.5px] text-cyan-300 hover:border-cyan-400/40"
                              >
                                Use {mid}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Cloud API Keys */}
              {providers?.keys && (
                <section className="space-y-2.5 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                  <div className="flex items-center gap-2 font-medium text-zinc-200">
                    <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                    <span>Cloud API Keys (OS Keyring)</span>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(providers.keys).map(([prov, info]) => (
                      <div
                        key={prov}
                        className="rounded-lg border border-sky-400/[0.12] bg-[#060E1F] p-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-zinc-200">{info.label}</span>
                          <span
                            className={`font-mono text-[10px] ${
                              info.configured ? "text-emerald-300" : "text-zinc-500"
                            }`}
                          >
                            {info.configured ? `${info.source} (${info.hint})` : "not set"}
                          </span>
                        </div>
                        <div className="mt-2 flex gap-1.5">
                          <input
                            type="password"
                            value={keyDrafts[prov] || ""}
                            onChange={(e) =>
                              setKeyDrafts((prev) => ({ ...prev, [prov]: e.target.value }))
                            }
                            placeholder={`Enter ${info.env_var}...`}
                            className="flex-1 rounded border border-sky-400/[0.16] bg-[#0D1C38] px-2 py-1 font-mono text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const val = (keyDrafts[prov] || "").trim();
                              if (!val) return;
                              const res = await onSaveProviderKey(prov, "set", val);
                              if (res.ok) {
                                setKeyDrafts((prev) => ({ ...prev, [prov]: "" }));
                                showNotice(`Saved ${info.label} key securely.`);
                              } else if (res.error) {
                                showNotice(res.error);
                              }
                            }}
                            className="rounded border border-sky-400/[0.2] bg-[#13284D] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#1B386B]"
                          >
                            Save
                          </button>
                          {info.configured && (
                            <button
                              type="button"
                              onClick={async () => {
                                await onSaveProviderKey(prov, "clear");
                                showNotice(`Cleared ${info.label} keyring entry.`);
                              }}
                              className="rounded border border-rose-500/25 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {/* TAB 2: AGENT & SANDBOX */}
          {tab === "agent" && (
            <>
              <section className="space-y-3 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="font-medium text-zinc-200">Execution Controls</div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">Mode</span>
                    <select
                      value={state.mode}
                      onChange={(e) => void onUpdateSettings({ mode: e.target.value })}
                      className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="agent">agent (workspace)</option>
                      <option value="chat">chat (no folder)</option>
                      <option value="diff">diff</option>
                      <option value="whole">whole</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">Thinking Effort</span>
                    <select
                      value={state.reasoning_effort || "off"}
                      onChange={(e) =>
                        void onUpdateSettings({ reasoning_effort: e.target.value })
                      }
                      className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2 py-1.5 font-mono text-xs text-zinc-100"
                    >
                      <option value="off">off (direct)</option>
                      <option value="low">low</option>
                      <option value="medium">medium</option>
                      <option value="high">high</option>
                      <option value="xhigh">xhigh (MyQwenEngine)</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">
                      Max Calls / Turn (1–200)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={state.max_calls}
                      onChange={(e) =>
                        void onUpdateSettings({ max_calls: Number(e.target.value) || 50 })
                      }
                      className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">Goal Steps (1–15)</span>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={state.goal_max_iterations}
                      onChange={(e) =>
                        void onUpdateSettings({
                          goal_max_iterations: Number(e.target.value) || 5,
                        })
                      }
                      className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </label>
                </div>

                {[
                  {
                    key: "plan_mode",
                    label: "Plan Mode",
                    desc: "Read-only; removes file write tools",
                    val: state.plan_mode,
                  },
                  {
                    key: "enable_reviewer",
                    label: "Opt-In Reviewer",
                    desc: "Post-edit call-graph aware JSON review",
                    val: state.enable_reviewer,
                  },
                  {
                    key: "auto_approve",
                    label: "Auto-Approve Edits",
                    desc: "Apply patches without waiting for Diff confirmation",
                    val: state.auto_approve,
                  },
                  {
                    key: "web_tools_enabled",
                    label: "Web Search Tools",
                    desc: "Enable web_search and fetch_url during runs",
                    val: state.web_tools_enabled,
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-zinc-200">{item.label}</div>
                      <div className="text-[10.5px] text-zinc-500">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={item.val}
                      onChange={(e) =>
                        void onUpdateSettings({ [item.key]: e.target.checked })
                      }
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>
                ))}
              </section>

              <section className="space-y-3 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="font-medium text-zinc-200">
                  Docker Test Sandbox (Optional)
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-500">
                  Used only when running isolated `/test` or `run_tests` inside Docker.
                  Not required for regular chatting, editing, or search.
                </p>
                <div className="grid grid-cols-[1fr_110px] gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">Sandbox Image</span>
                    <input
                      type="text"
                      value={sandboxImageDraft}
                      onChange={(e) => setSandboxImageDraft(e.target.value)}
                      onBlur={() =>
                        sandboxImageDraft.trim() &&
                        void onUpdateSettings({ sandbox_image: sandboxImageDraft.trim() })
                      }
                      className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-500">Timeout (s)</span>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={state.test_timeout}
                      onChange={(e) =>
                        void onUpdateSettings({
                          test_timeout: Number(e.target.value) || 15,
                        })
                      }
                      className="w-full rounded-lg border border-sky-400/[0.18] bg-[#060E1F] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </label>
                </div>
              </section>
            </>
          )}

          {/* TAB 3: WORKSPACE & APPEARANCE */}
          {tab === "workspace" && (
            <>
              <section className="space-y-3 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-200">Active Workspace</span>
                  <button
                    type="button"
                    onClick={() => onSwitchWorkspace()}
                    className="flex items-center gap-1.5 rounded-lg border border-sky-400/[0.2] bg-[#13284D] px-2.5 py-1 text-[11.5px] font-medium text-zinc-100 hover:bg-[#1B386B]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Choose Folder...</span>
                  </button>
                </div>

                <div className="rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2 font-mono text-[11px] text-zinc-300 break-all">
                  {state.workspace}
                </div>

                {recentWorkspaces.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>Recent Folders</span>
                      <button
                        type="button"
                        onClick={onClearRecentWorkspaces}
                        className="text-zinc-500 hover:text-zinc-300"
                      >
                        Clear
                      </button>
                    </div>
                    {recentWorkspaces.map((ws) => (
                      <button
                        key={ws}
                        type="button"
                        onClick={() => onSwitchWorkspace(ws)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-left font-mono text-[11px] transition ${
                          ws.toLowerCase() === state.workspace.toLowerCase()
                            ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-200"
                            : "border-sky-400/[0.12] bg-[#060E1F] text-zinc-400 hover:border-sky-400/[0.26] hover:text-zinc-200"
                        }`}
                      >
                        <span className="truncate">{ws}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="font-medium text-zinc-200">Desktop Appearance</div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-zinc-500">Chat Font Size</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["compact", "default", "large"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onUpdateUiPrefs({ fontSize: sz })}
                        className={`rounded-lg border py-1.5 capitalize transition ${
                          uiPrefs.fontSize === sz
                            ? "border-cyan-500/40 bg-cyan-500/12 text-cyan-200"
                            : "border-sky-400/[0.14] bg-[#060E1F] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2">
                  <div>
                    <div className="font-medium text-zinc-200">
                      Side-by-Side Diff by Default
                    </div>
                    <div className="text-[10.5px] text-zinc-500">
                      Uncheck to default to unified single-column diffs
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={uiPrefs.defaultSplitDiff}
                    onChange={(e) =>
                      onUpdateUiPrefs({ defaultSplitDiff: e.target.checked })
                    }
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2">
                  <div>
                    <div className="font-medium text-zinc-200">
                      Auto-Open Diff Inspector on Edits
                    </div>
                    <div className="text-[10.5px] text-zinc-500">
                      Slide open right pane when patch approvals arrive
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={uiPrefs.autoOpenDiff}
                    onChange={(e) =>
                      onUpdateUiPrefs({ autoOpenDiff: e.target.checked })
                    }
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>
              </section>
            </>
          )}

          {/* TAB 4: MCP, CUSTOM COMMANDS & ENVIRONMENT DOCTOR */}
          {tab === "diagnostics" && (
            <>
              {/* Environment Doctor */}
              <section className="space-y-2.5 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-medium text-zinc-200">
                    <Activity className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Environment Doctor</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshDiagnostics()}
                    className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingExtra ? "animate-spin" : ""}`}
                    />
                    <span>Re-run</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {doctorChecks.map((chk) => {
                    const isInfoOnly =
                      !chk.ok && (chk.status === "OFFLINE" || chk.status === "NONE");
                    return (
                      <div
                        key={chk.name}
                        className="flex items-start gap-2.5 rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2"
                      >
                        {chk.ok ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : isInfoOnly ? (
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                        ) : (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-zinc-200">{chk.name}</span>
                            <span
                              className={`font-mono text-[10px] ${
                                chk.ok
                                  ? "text-emerald-400"
                                  : isInfoOnly
                                    ? "text-zinc-500"
                                    : "text-amber-300"
                              }`}
                            >
                              {chk.status}
                            </span>
                          </div>
                          <div className="mt-0.5 break-words text-[10.5px] leading-relaxed text-zinc-400">
                            {chk.detail}
                          </div>
                          {chk.name === "Docker Daemon" && !chk.ok && (
                            <div className="mt-1 text-[10.5px] text-zinc-500">
                              Docker Desktop is not running. Only needed if you run isolated
                              sandbox tests (`/test`).
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* MCP Servers */}
              <section className="space-y-2.5 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-medium text-zinc-200">
                    <Server className="h-3.5 w-3.5 text-amber-400" />
                    <span>MCP Servers ({mcpServers.length})</span>
                  </div>
                  <div className="flex rounded-md border border-sky-400/[0.14] bg-[#060E1F] p-0.5 text-[10px]">
                    {(["stdio", "http", "sse"] as const).map((tr) => (
                      <button
                        key={tr}
                        type="button"
                        onClick={() => setMcpTransport(tr)}
                        className={`rounded px-2 py-0.5 uppercase transition ${
                          mcpTransport === tr
                            ? "bg-[#13284D] text-zinc-100"
                            : "text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        {tr}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-500">
                  {mcpTransport === "stdio"
                    ? "Local stdio subprocess — talks over stdin/stdout (no IP or port needed). Example: npx -y @modelcontextprotocol/server-filesystem ."
                    : `Remote ${mcpTransport.toUpperCase()} endpoint — connect to a local or remote MCP URL (e.g. http://127.0.0.1:9876/mcp).`}
                </p>

                {mcpServers.map((srv) => (
                  <div
                    key={srv.name}
                    className="flex items-center justify-between rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono text-zinc-200">
                        <span>{srv.name}</span>
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] uppercase text-zinc-400">
                          {srv.transport || (srv.url ? "http" : "stdio")}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[10px] text-zinc-500">
                        {srv.url ? srv.url : `${srv.command} ${srv.args.join(" ")}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                        {srv.connected ? `${srv.tools.length} tools` : "configured"}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await onRemoveMcpServer(srv.name);
                          await refreshDiagnostics();
                        }}
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!mcpName.trim()) return;
                    const payload =
                      mcpTransport === "stdio"
                        ? {
                            name: mcpName.trim(),
                            transport: "stdio" as const,
                            command: mcpCommand.trim(),
                            args: mcpArgs.trim(),
                          }
                        : {
                            name: mcpName.trim(),
                            transport: mcpTransport,
                            url: mcpUrl.trim(),
                            headers: mcpAuthHeader.trim()
                              ? { Authorization: mcpAuthHeader.trim() }
                              : undefined,
                          };
                    const res = await onAddMcpServer(payload);
                    if (res.ok) {
                      setMcpName("");
                      setMcpCommand("");
                      setMcpArgs("");
                      setMcpUrl("");
                      setMcpAuthHeader("");
                      await refreshDiagnostics();
                      showNotice("MCP server added.");
                    } else if (res.error) {
                      showNotice(res.error);
                    }
                  }}
                  className="space-y-1.5 pt-1"
                >
                  {mcpTransport === "stdio" ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={mcpName}
                        onChange={(e) => setMcpName(e.target.value)}
                        placeholder="name"
                        className="rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                      />
                      <input
                        type="text"
                        value={mcpCommand}
                        onChange={(e) => setMcpCommand(e.target.value)}
                        placeholder="command"
                        className="rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                      />
                      <div className="flex gap-1">
                        <input
                          type="text"
                          value={mcpArgs}
                          onChange={(e) => setMcpArgs(e.target.value)}
                          placeholder="args"
                          className="min-w-0 flex-1 rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                        />
                        <button
                          type="submit"
                          aria-label="Add MCP server"
                          className="rounded border border-sky-400/[0.2] bg-[#13284D] px-2 py-1 text-zinc-200 hover:bg-[#1B386B]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-[120px_1fr] gap-1.5">
                        <input
                          type="text"
                          value={mcpName}
                          onChange={(e) => setMcpName(e.target.value)}
                          placeholder="name"
                          className="rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                        />
                        <input
                          type="text"
                          value={mcpUrl}
                          onChange={(e) => setMcpUrl(e.target.value)}
                          placeholder="http://127.0.0.1:9876/mcp"
                          className="rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="password"
                          value={mcpAuthHeader}
                          onChange={(e) => setMcpAuthHeader(e.target.value)}
                          placeholder="Optional Authorization header (e.g. Bearer ...)"
                          className="min-w-0 flex-1 rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                        />
                        <button
                          type="submit"
                          className="rounded border border-sky-400/[0.2] bg-[#13284D] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#1B386B]"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              </section>

              {/* Custom Slash Commands */}
              <section className="space-y-2.5 rounded-xl border border-sky-400/[0.14] bg-[#0D1C38] p-4">
                <div className="flex items-center gap-2 font-medium text-zinc-200">
                  <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Custom /commands ({state.custom_commands.length})</span>
                </div>

                {state.custom_commands.map((c) => (
                  <div
                    key={`${c.scope}-${c.name}`}
                    className="flex items-center justify-between rounded-lg border border-sky-400/[0.12] bg-[#060E1F] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-cyan-300">
                        {c.slash_name}{" "}
                        <span className="text-[10px] text-zinc-500">[{c.scope}]</span>
                      </div>
                      <div className="truncate text-[10.5px] text-zinc-500">
                        {c.description || c.template}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteCustomCommand(c.name, c.scope)}
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!cmdName.trim() || !cmdTemplate.trim()) return;
                    const res = await onSaveCustomCommand({
                      name: cmdName.trim(),
                      description: cmdDesc.trim(),
                      template: cmdTemplate.trim(),
                      scope: cmdScope,
                    });
                    if (res.ok) {
                      setCmdName("");
                      setCmdDesc("");
                      setCmdTemplate("");
                      showNotice("Custom slash command saved.");
                    } else if (res.error) {
                      showNotice(res.error);
                    }
                  }}
                  className="space-y-1.5 pt-1"
                >
                  <div className="grid grid-cols-[1fr_95px] gap-1.5">
                    <input
                      type="text"
                      value={cmdName}
                      onChange={(e) => setCmdName(e.target.value)}
                      placeholder="name (e.g. review-pr)"
                      className="rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                    />
                    <select
                      value={cmdScope}
                      onChange={(e) => setCmdScope(e.target.value)}
                      className="rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 text-[11px] text-zinc-200"
                    >
                      <option value="global">global</option>
                      <option value="workspace">workspace</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={cmdDesc}
                    onChange={(e) => setCmdDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    className="w-full rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 text-[11px] text-zinc-200"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={cmdTemplate}
                      onChange={(e) => setCmdTemplate(e.target.value)}
                      placeholder="Prompt template (use {{args}})"
                      className="flex-1 rounded border border-sky-400/[0.16] bg-[#060E1F] px-2 py-1 font-mono text-[11px] text-zinc-200"
                    />
                    <button
                      type="submit"
                      className="rounded border border-sky-400/[0.2] bg-[#13284D] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#1B386B]"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
