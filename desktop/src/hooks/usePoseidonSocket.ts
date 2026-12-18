import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  CallGraphPayload,
  ChatTurn,
  CommandResultPayload,
  DiffApprovalPending,
  DoctorCheck,
  GitDiffPayload,
  McpServerItem,
  PoseidonState,
  ProvidersPayload,
  ToolEventItem,
} from "../types/poseidon";

interface BackendInfo {
  url: string;
  ws_url: string;
  port: number;
  workspace: string;
  ready: boolean;
  needs_workspace_picker?: boolean;
  recent_workspaces?: string[];
}

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function nextId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function hydrateTurns(
  raw: Array<{ role: string; content: string; images?: string[] }> | undefined
): ChatTurn[] {
  if (!raw?.length) return [];
  return raw.map((m) => ({
    id: nextId(),
    role: m.role === "user" ? "user" : m.role === "assistant" ? "assistant" : "system",
    content: m.content || "",
    images: m.images,
  }));
}

export function usePoseidonSocket() {
  const [backendUrl, setBackendUrl] = useState<string | null>(null);
  const [needsWorkspacePicker, setNeedsWorkspacePicker] = useState(false);
  const [nativeRecentWorkspaces, setNativeRecentWorkspaces] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [state, setState] = useState<PoseidonState | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeModelCall, setActiveModelCall] = useState<{
    callIndex: number;
    maxCalls: number;
    model: string;
  } | null>(null);
  const [pendingDiff, setPendingDiff] = useState<DiffApprovalPending | null>(null);
  const [gitDiff, setGitDiff] = useState<GitDiffPayload | null>(null);
  const [providers, setProviders] = useState<ProvidersPayload | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const activeAssistantIdRef = useRef<string | null>(null);

  // 1. Resolve backend URL via Tauri sidecar manager (or dev localhost:2701 fallback).
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        if (isTauriEnv()) {
          const info = await invoke<BackendInfo>("ensure_backend_ready");
          if (!cancelled) {
            setBackendUrl(info.url);
            setNeedsWorkspacePicker(Boolean(info.needs_workspace_picker));
            if (Array.isArray(info.recent_workspaces)) {
              setNativeRecentWorkspaces(info.recent_workspaces);
            }
          }
        } else {
          const fallbackUrl =
            typeof window !== "undefined" &&
            window.location.origin.startsWith("http") &&
            window.location.port !== "1420"
              ? window.location.origin
              : "http://127.0.0.1:2701";
          setBackendUrl(fallbackUrl);
        }
      } catch (err) {
        if (!cancelled) {
          setBootError(err instanceof Error ? err.message : String(err));
        }
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchProviders = useCallback(async (base?: string) => {
    const target = base ?? backendUrl;
    if (!target) return null;
    try {
      const resp = await fetch(`${target}/api/providers`);
      if (!resp.ok) return null;
      const data = (await resp.json()) as ProvidersPayload;
      setProviders(data);
      return data;
    } catch {
      return null;
    }
  }, [backendUrl]);

  const fetchGitDiff = useCallback(
    async (path?: string) => {
      if (!backendUrl) return null;
      const q = path ? `?path=${encodeURIComponent(path)}` : "";
      const resp = await fetch(`${backendUrl}/api/git-diff${q}`);
      if (!resp.ok) return null;
      const data = (await resp.json()) as GitDiffPayload;
      setGitDiff(data);
      return data;
    },
    [backendUrl]
  );

  // 2. Maintain single WebSocket connection to local 127.0.0.1 backend (zero polling).
  useEffect(() => {
    if (!backendUrl) return;
    let closedByCleanup = false;
    let attempt = 0;

    const connect = () => {
      if (closedByCleanup) return;
      const wsUrl = backendUrl.replace(/^http/, "ws") + "/ws";
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        setBootError(null);
        // One-time initial probe for MyQwenEngine / provider status pill
        void fetchProviders(backendUrl);
      };

      ws.onclose = () => {
        setConnected(false);
        setIsRunning(false);
        if (!closedByCleanup) {
          const delay = Math.min(4000, 350 * Math.pow(1.6, attempt++));
          reconnectTimer.current = window.setTimeout(connect, delay);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as Record<string, any>;
          const type = String(msg.type || "");

          if (type === "connected") {
            if (msg.state) setState(msg.state as PoseidonState);
            if (Array.isArray(msg.messages)) {
              setTurns(hydrateTurns(msg.messages));
            }
            return;
          }

          if (type === "state_update" && msg.state) {
            setState(msg.state as PoseidonState);
            return;
          }

          if (type === "model_call") {
            setIsRunning(true);
            setActiveModelCall({
              callIndex: Number(msg.call_index || 1),
              maxCalls: Number(msg.max_calls || 8),
              model: String(msg.model || ""),
            });
            setTurns((prev) => {
              if (activeAssistantIdRef.current) return prev;
              const id = nextId();
              activeAssistantIdRef.current = id;
              return [
                ...prev,
                {
                  id,
                  role: "assistant",
                  content: "",
                  streaming: true,
                  model: String(msg.model || ""),
                  toolEvents: [],
                },
              ];
            });
            return;
          }

          if (type === "thinking") {
            const delta = String(msg.delta || "");
            if (!delta) return;
            setTurns((prev) => {
              const targetId = activeAssistantIdRef.current;
              if (!targetId) {
                const id = nextId();
                activeAssistantIdRef.current = id;
                return [
                  ...prev,
                  {
                    id,
                    role: "assistant",
                    content: "",
                    thinking: delta,
                    streaming: true,
                    toolEvents: [],
                  },
                ];
              }
              return prev.map((t) =>
                t.id === targetId
                  ? { ...t, thinking: (t.thinking || "") + delta, streaming: true }
                  : t
              );
            });
            return;
          }

          if (type === "token") {
            const delta = String(msg.delta || "");
            if (!delta) return;
            setTurns((prev) => {
              const targetId = activeAssistantIdRef.current;
              if (!targetId) {
                const id = nextId();
                activeAssistantIdRef.current = id;
                return [
                  ...prev,
                  {
                    id,
                    role: "assistant",
                    content: delta,
                    streaming: true,
                    toolEvents: [],
                  },
                ];
              }
              return prev.map((t) =>
                t.id === targetId ? { ...t, content: t.content + delta, streaming: true } : t
              );
            });
            return;
          }

          if (type === "tool_result" && msg.event) {
            const evItem = msg.event as ToolEventItem;
            setTurns((prev) => {
              const targetId = activeAssistantIdRef.current;
              if (!targetId) {
                const id = nextId();
                activeAssistantIdRef.current = id;
                return [
                  ...prev,
                  {
                    id,
                    role: "assistant",
                    content: "",
                    streaming: true,
                    toolEvents: [evItem],
                  },
                ];
              }
              return prev.map((t) =>
                t.id === targetId
                  ? { ...t, toolEvents: [...(t.toolEvents || []), evItem] }
                  : t
              );
            });
            return;
          }

          if (type === "diff_approval_request") {
            setPendingDiff({
              approval_id: String(msg.approval_id || ""),
              diff: String(msg.diff || ""),
            });
            return;
          }

          if (type === "diff_auto_applied") {
            setGitDiff({
              available: true,
              files: [],
              diff: String(msg.diff || ""),
            });
            return;
          }

          if (type === "test_result" && msg.result) {
            const targetId = activeAssistantIdRef.current;
            if (targetId) {
              setTurns((prev) =>
                prev.map((t) => (t.id === targetId ? { ...t, testResult: msg.result } : t))
              );
            } else {
              setTurns((prev) => [
                ...prev,
                {
                  id: nextId(),
                  role: "system",
                  content: "",
                  testResult: msg.result,
                },
              ]);
            }
            return;
          }

          if (type === "command_result" && msg.result) {
            const cmdRes = msg.result as CommandResultPayload;
            if (cmdRes.state) setState(cmdRes.state);
            setIsRunning(false);
            setActiveModelCall(null);
            activeAssistantIdRef.current = null;

            if (cmdRes.clear_stream) {
              setTurns([
                {
                  id: nextId(),
                  role: "system",
                  content: cmdRes.message || "Started a fresh session.",
                  commandResult: cmdRes,
                },
              ]);
              return;
            }
            if (cmdRes.hydrate_messages) {
              setTurns([
                ...hydrateTurns(cmdRes.hydrate_messages),
                {
                  id: nextId(),
                  role: "system",
                  content: cmdRes.message || cmdRes.title,
                  commandResult: cmdRes,
                },
              ]);
              return;
            }
            setTurns((prev) => [
              ...prev,
              {
                id: nextId(),
                role: "system",
                content: cmdRes.message || cmdRes.title,
                commandResult: cmdRes,
              },
            ]);
            return;
          }

          if (type === "goal_started") {
            setIsRunning(true);
            const id = nextId();
            activeAssistantIdRef.current = id;
            setTurns((prev) => [
              ...prev,
              {
                id,
                role: "assistant",
                content: `Goal started: **${String(msg.objective || "")}** (max ${msg.max_iterations} steps)`,
                streaming: true,
                toolEvents: [],
              },
            ]);
            return;
          }

          if (type === "goal_plan") {
            const id = activeAssistantIdRef.current;
            if (id) {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === id
                    ? { ...t, content: `${t.content}\n\n${String(msg.plan || "")}` }
                    : t
                )
              );
            }
            return;
          }

          if (type === "goal_iteration_complete" && msg.record) {
            const rec = msg.record as Record<string, any>;
            const id = activeAssistantIdRef.current;
            if (id) {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === id
                    ? {
                        ...t,
                        content: `${t.content}\n\n**Step ${rec.iteration}:** ${String(rec.summary || rec.status || "")}`,
                      }
                    : t
                )
              );
            }
            return;
          }

          if (type === "goal_complete" && msg.result) {
            if (msg.state) setState(msg.state as PoseidonState);
            setIsRunning(false);
            setActiveModelCall(null);
            const res = msg.result as Record<string, any>;
            const id = activeAssistantIdRef.current;
            activeAssistantIdRef.current = null;
            if (id) {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === id
                    ? {
                        ...t,
                        streaming: false,
                        content: String(res.final_summary || t.content),
                      }
                    : t
                )
              );
            }
            return;
          }

          if (type === "run_complete" && msg.result) {
            if (msg.state) setState(msg.state as PoseidonState);
            setIsRunning(false);
            setActiveModelCall(null);
            const res = msg.result as Record<string, any>;
            const finalResponse = String(res.final_response || "");
            const targetId = activeAssistantIdRef.current;
            activeAssistantIdRef.current = null;

            setTurns((prev) => {
              if (!targetId) {
                return [
                  ...prev,
                  {
                    id: nextId(),
                    role: "assistant",
                    content: finalResponse,
                    streaming: false,
                    toolEvents: Array.isArray(res.tool_events) ? res.tool_events : [],
                    reviewReport: res.review_report ?? null,
                    testResult: res.last_test_result ?? null,
                    elapsedSeconds: res.elapsed_seconds,
                    callsMade: res.calls_made,
                    maxCalls: res.max_calls,
                  },
                ];
              }
              return prev.map((t) =>
                t.id === targetId
                  ? {
                      ...t,
                      content: finalResponse || t.content,
                      streaming: false,
                      reviewReport: res.review_report ?? null,
                      testResult: res.last_test_result ?? t.testResult ?? null,
                      elapsedSeconds: res.elapsed_seconds,
                      callsMade: res.calls_made,
                      maxCalls: res.max_calls,
                    }
                  : t
              );
            });
            return;
          }

          if (type === "error") {
            setIsRunning(false);
            setActiveModelCall(null);
            const errMsg = String(msg.message || "Unknown backend error");
            const targetId = activeAssistantIdRef.current;
            activeAssistantIdRef.current = null;
            if (targetId) {
              setTurns((prev) =>
                prev.map((t) =>
                  t.id === targetId ? { ...t, streaming: false, error: errMsg } : t
                )
              );
            } else {
              setTurns((prev) => [
                ...prev,
                { id: nextId(), role: "system", content: errMsg, error: errMsg },
              ]);
            }
          }
        } catch {
          // Ignore malformed non-JSON frame
        }
      };
    };

    connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer.current !== null) {
        window.clearTimeout(reconnectTimer.current);
      }
      wsRef.current?.close();
    };
  }, [backendUrl, fetchProviders]);

  const sendPrompt = useCallback(
    (promptText: string, images: Array<{ name: string; data_url: string }> = []) => {
      const clean = promptText.trim();
      if (!clean && images.length === 0) return;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

      setTurns((prev) => [
        ...prev,
        {
          id: nextId(),
          role: "user",
          content: clean,
          images: images.map((i) => i.data_url),
        },
      ]);
      activeAssistantIdRef.current = null;
      if (!clean.startsWith("/") || clean.startsWith("/goal")) {
        setIsRunning(true);
      }
      wsRef.current.send(
        JSON.stringify({
          type: "prompt",
          prompt: clean,
          images,
        })
      );
    },
    []
  );

  const respondDiffApproval = useCallback((approvalId: string, approved: boolean) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: "diff_approval_response",
        approval_id: approvalId,
        approved,
      })
    );
    setPendingDiff(null);
  }, []);

  const updateSettings = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!backendUrl) return null;
      const resp = await fetch(`${backendUrl}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!resp.ok) return null;
      const updated = (await resp.json()) as PoseidonState;
      setState(updated);
      return updated;
    },
    [backendUrl]
  );

  const runSlashCommand = useCallback(
    async (command: string): Promise<CommandResultPayload | null> => {
      if (!backendUrl) return null;
      const resp = await fetch(`${backendUrl}/api/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command }),
      });
      const data = (await resp.json()) as CommandResultPayload;
      if (data.state) setState(data.state);
      if (data.clear_stream) {
        setTurns([]);
      } else if (data.hydrate_messages) {
        setTurns(hydrateTurns(data.hydrate_messages));
      } else {
        setTurns((prev) => [
          ...prev,
          {
            id: nextId(),
            role: "system",
            content: data.message || data.title,
            commandResult: data,
          },
        ]);
      }
      return data;
    },
    [backendUrl]
  );

  const loadSession = useCallback(
    async (sessionId: string) => {
      if (!backendUrl) return;
      const resp = await fetch(`${backendUrl}/api/sessions/load`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        state: PoseidonState;
        messages: Array<{ role: string; content: string; images?: string[] }>;
      };
      setState(data.state);
      setTurns(hydrateTurns(data.messages));
    },
    [backendUrl]
  );

  const clearSession = useCallback(async () => {
    if (!backendUrl) return;
    const resp = await fetch(`${backendUrl}/api/sessions/clear`, { method: "POST" });
    if (!resp.ok) return;
    const data = (await resp.json()) as { state: PoseidonState };
    setState(data.state);
    setTurns([]);
  }, [backendUrl]);

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!backendUrl) return;
      const resp = await fetch(`${backendUrl}/api/sessions/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { cleared_active: boolean; state: PoseidonState };
      setState(data.state);
      if (data.cleared_active) setTurns([]);
    },
    [backendUrl]
  );

  const switchWorkspace = useCallback(
    async (path?: string) => {
      if (!backendUrl) return null;
      let targetPath = path;
      if (!targetPath && isTauriEnv()) {
        const picked = await invoke<string | null>("pick_workspace_folder");
        if (!picked) return null;
        targetPath = picked;
      }
      if (!targetPath) return null;
      const resp = await fetch(`${backendUrl}/api/workspace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: targetPath }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to switch workspace");
      }
      const data = (await resp.json()) as { state: PoseidonState };
      let nextState = data.state;
      if (nextState.mode === "chat") {
        const modeResp = await fetch(`${backendUrl}/api/settings`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "agent" }),
        });
        if (modeResp.ok) {
          nextState = (await modeResp.json()) as PoseidonState;
        }
      }
      setState(nextState);
      setTurns([]);
      setGitDiff(null);
      setNeedsWorkspacePicker(false);
      if (isTauriEnv() && nextState?.workspace) {
        try {
          const updatedRecent = await invoke<string[]>("save_last_workspace", {
            path: nextState.workspace,
          });
          setNativeRecentWorkspaces(updatedRecent);
        } catch {
          // Non-fatal persistence error
        }
      }
      return nextState;
    },
    [backendUrl]
  );

  const fetchFile = useCallback(
    async (relPath: string): Promise<{ path: string; lines: number; content: string }> => {
      if (!backendUrl) throw new Error("Backend not ready");
      const resp = await fetch(
        `${backendUrl}/api/file?path=${encodeURIComponent(relPath)}`
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `Failed to load ${relPath}`);
      return data;
    },
    [backendUrl]
  );

  const fetchCallGraph = useCallback(
    async (opts: { path?: string; symbol?: string; direction?: string } = {}) => {
      if (!backendUrl) throw new Error("Backend not ready");
      const params = new URLSearchParams();
      if (opts.path) params.set("path", opts.path);
      if (opts.symbol) params.set("symbol", opts.symbol);
      if (opts.direction) params.set("direction", opts.direction);
      const resp = await fetch(`${backendUrl}/api/call-graph?${params.toString()}`);
      return (await resp.json()) as CallGraphPayload;
    },
    [backendUrl]
  );

  const fetchDoctor = useCallback(async (): Promise<DoctorCheck[]> => {
    if (!backendUrl) return [];
    const resp = await fetch(`${backendUrl}/api/doctor`);
    const data = await resp.json();
    return data.checks || [];
  }, [backendUrl]);

  const fetchMcp = useCallback(async (): Promise<{
    servers: McpServerItem[];
    warnings: string[];
  }> => {
    if (!backendUrl) return { servers: [], warnings: [] };
    const resp = await fetch(`${backendUrl}/api/mcp`);
    return await resp.json();
  }, [backendUrl]);

  const undoLast = useCallback(async () => {
    if (!backendUrl) return;
    const resp = await fetch(`${backendUrl}/api/undo`, { method: "POST" });
    const data = await resp.json();
    if (data.state) setState(data.state);
    setTurns((prev) => [
      ...prev,
      {
        id: nextId(),
        role: "system",
        content: data.undone
          ? `Restored checkpoint #${data.checkpoint_id}: ${(data.restored || []).join(", ")}`
          : data.message || "Nothing to undo.",
      },
    ]);
  }, [backendUrl]);

  const compactNow = useCallback(async () => {
    if (!backendUrl) return;
    const resp = await fetch(`${backendUrl}/api/compact`, { method: "POST" });
    const data = await resp.json();
    if (data.state) setState(data.state);
    setTurns((prev) => [
      ...prev,
      {
        id: nextId(),
        role: "system",
        content: `Compacted context: masked ${data.stats?.masked_count ?? 0} tool outputs (~${data.stats?.estimated_tokens_saved ?? 0} tokens saved).`,
      },
    ]);
  }, [backendUrl]);

  const cancelRun = useCallback(async () => {
    if (!backendUrl) return;
    await fetch(`${backendUrl}/api/cancel`, { method: "POST" });
  }, [backendUrl]);

  const saveLocalUrls = useCallback(
    async (urls: {
      ollama_base_url: string;
      lmstudio_base_url: string;
      local_ai_base_url: string;
    }) => {
      if (!backendUrl) return null;
      const resp = await fetch(`${backendUrl}/api/providers/local-urls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(urls),
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data.state) setState(data.state as PoseidonState);
      await fetchProviders(backendUrl);
      return data;
    },
    [backendUrl, fetchProviders]
  );

  const saveProviderKey = useCallback(
    async (provider: string, action: "set" | "clear", apiKey = "") => {
      if (!backendUrl) return { ok: false, error: "Backend not ready" };
      const resp = await fetch(`${backendUrl}/api/providers/key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, action, api_key: apiKey }),
      });
      const data = await resp.json();
      if (!resp.ok) return { ok: false, error: data.error || "Failed to update key" };
      if (data.state) setState(data.state as PoseidonState);
      await fetchProviders(backendUrl);
      return { ok: true };
    },
    [backendUrl, fetchProviders]
  );

  const addCustomModel = useCallback(
    async (modelId: string, activate = true) => {
      if (!backendUrl) return { ok: false, error: "Backend not ready" };
      const resp = await fetch(`${backendUrl}/api/models/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model_id: modelId, activate }),
      });
      const data = await resp.json();
      if (!resp.ok) return { ok: false, error: data.error || "Failed to add model" };
      if (data.state) setState(data.state as PoseidonState);
      return { ok: true };
    },
    [backendUrl]
  );

  const removeCustomModel = useCallback(
    async (modelId: string) => {
      if (!backendUrl) return;
      const resp = await fetch(`${backendUrl}/api/models/remove`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model_id: modelId }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.state) setState(data.state as PoseidonState);
      }
    },
    [backendUrl]
  );

  const addMcpServer = useCallback(
    async (payload: {
      name: string;
      transport: "stdio" | "http" | "sse";
      command?: string;
      args?: string;
      url?: string;
      headers?: Record<string, string>;
    }) => {
      if (!backendUrl) return { ok: false, error: "Backend not ready" };
      const resp = await fetch(`${backendUrl}/api/mcp/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) return { ok: false, error: data.error || "Failed to add MCP server" };
      if (data.state) setState(data.state as PoseidonState);
      return { ok: true };
    },
    [backendUrl]
  );

  const removeMcpServer = useCallback(
    async (name: string) => {
      if (!backendUrl) return;
      const resp = await fetch(`${backendUrl}/api/mcp/remove`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.state) setState(data.state as PoseidonState);
      }
    },
    [backendUrl]
  );

  const saveCustomCommand = useCallback(
    async (payload: {
      name: string;
      description: string;
      template: string;
      scope: string;
    }) => {
      if (!backendUrl) return { ok: false, error: "Backend not ready" };
      const resp = await fetch(`${backendUrl}/api/custom-commands/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) return { ok: false, error: data.error || "Failed to save command" };
      if (data.state) setState(data.state as PoseidonState);
      return { ok: true };
    },
    [backendUrl]
  );

  const deleteCustomCommand = useCallback(
    async (name: string, scope: string) => {
      if (!backendUrl) return;
      const resp = await fetch(`${backendUrl}/api/custom-commands/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, scope }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.state) setState(data.state as PoseidonState);
      }
    },
    [backendUrl]
  );

  return {
    backendUrl,
    needsWorkspacePicker,
    dismissWorkspacePicker: () => setNeedsWorkspacePicker(false),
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
  };
}
