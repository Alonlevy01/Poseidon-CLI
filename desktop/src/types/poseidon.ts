export interface RecommendedModel {
  id: string;
  notes: string;
  custom: boolean;
}

export interface SessionSummary {
  session_id: string;
  created_at?: string;
  updated_at?: string;
  message_count: number;
  model: string;
  plan_mode: boolean;
  title: string;
}

export interface CheckpointItem {
  id: number;
  label: string;
  created_at: string;
}

export interface SessionStats {
  turns: number;
  prompt_tokens: number;
  completion_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
  cost_usd: number;
  tokens_masked: number;
}

export interface SlashCommandMeta {
  name: string;
  usage: string;
  desc: string;
}

export interface CustomCommandMeta {
  name: string;
  slash_name: string;
  scope: string;
  description: string;
  template: string;
}

export interface PoseidonState {
  app_name: string;
  version: string;
  workspace: string;
  workspace_folder: string;
  model: string;
  mode: "agent" | "diff" | "whole" | string;
  recommended_models: RecommendedModel[];
  custom_models: string[];
  plan_mode: boolean;
  auto_approve: boolean;
  enable_reviewer: boolean;
  reasoning_effort?: string;
  max_calls: number;
  test_timeout: number;
  sandbox_image: string;
  web_tools_enabled: boolean;
  goal_max_iterations: number;
  auto_close_seconds: number;
  ollama_base_url: string;
  lmstudio_base_url: string;
  local_ai_base_url: string;
  mcp_server_count: number;
  session_id: string;
  memory_sources: string[];
  files: string[];
  sessions: SessionSummary[];
  checkpoints: CheckpointItem[];
  context_chars: number;
  context_tokens_est?: number;
  context_limit_tokens?: number;
  context_breakdown?: {
    system_tokens: number;
    conversation_tokens: number;
    tool_tokens: number;
    masked_saved_tokens: number;
  };
  message_count: number;
  session_stats: SessionStats;
  custom_commands: CustomCommandMeta[];
  slash_commands: SlashCommandMeta[];
}

export interface ToolEventItem {
  call_index: number;
  tool_call_id: string;
  tool_name: string;
  ok: boolean;
  summary: string;
}

export interface ReviewIssue {
  file: string;
  line: number | null;
  description: string;
  fix: string;
}

export interface ReviewReport {
  approved: boolean;
  severity: "none" | "minor" | "major";
  issues: ReviewIssue[];
  summary: string;
  skipped_reason?: string | null;
  impacted_dependents?: string[];
}

export interface TestRunResult {
  command?: string;
  verified: boolean;
  passed: number;
  failed: number;
  errors: number;
  total: number;
  exit_code: number;
  duration_seconds?: number;
  stdout?: string;
  stderr?: string;
  unverified_reason?: string | null;
}

export interface CommandResultPayload {
  ok: boolean;
  command: string;
  title: string;
  kind?: "table" | "files" | "search_hits";
  message?: string;
  code?: string;
  columns?: string[];
  rows?: string[][];
  files?: string[];
  hits?: Array<{ path: string; location: string; symbol: string; detail: string }>;
  warnings?: string[];
  clear_stream?: boolean;
  hydrate_messages?: Array<{ role: string; content: string; images?: string[] }>;
  state?: PoseidonState;
}

export interface ChatTurn {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  thinking?: string;
  images?: string[];
  streaming?: boolean;
  model?: string;
  toolEvents?: ToolEventItem[];
  reviewReport?: ReviewReport | null;
  testResult?: TestRunResult | null;
  commandResult?: CommandResultPayload | null;
  elapsedSeconds?: number;
  callsMade?: number;
  maxCalls?: number;
  error?: string;
}

export interface DiffApprovalPending {
  approval_id: string;
  diff: string;
}

export interface CallGraphPayload {
  files_scanned: number;
  elapsed_ms: number;
  function_count: number;
  edge_count: number;
  parse_errors: string[];
  path?: string;
  query?: string;
  imports?: string[] | Record<string, string[]>;
  imported_by?: string[] | Record<string, string[]>;
  definitions?: Array<{ path: string; symbol: string; start_line: number; end_line: number }>;
  callers?: Array<{ caller_path: string; caller_symbol: string; callee_name: string; line: number }>;
  callees?: Array<{ caller_path: string; caller_symbol: string; callee_name: string; line: number }>;
  functions?: Array<{ path: string; symbol: string; start_line: number; end_line: number }>;
  summary?: string;
}

export interface GitDiffPayload {
  available: boolean;
  files: Array<{ status: string; path: string }>;
  diff: string;
  error?: string;
}

export interface LocalProviderProbe {
  base_url: string;
  reachable: boolean;
  models: string[];
  error?: string | null;
}

export interface ProvidersPayload {
  keys: Record<
    string,
    {
      label: string;
      configured: boolean;
      source: string;
      hint: string;
      env_var: string;
      preferred_source?: string;
    }
  >;
  local: Record<string, LocalProviderProbe>;
  presets: Array<{ id: string; notes: string }>;
  ollama_base_url: string;
  lmstudio_base_url: string;
  local_ai_base_url: string;
}

export interface DoctorCheck {
  name: string;
  status: string;
  ok: boolean;
  detail: string;
}

export interface McpServerItem {
  name: string;
  transport?: "stdio" | "http" | "sse" | string;
  url?: string;
  command: string;
  args: string[];
  connected: boolean;
  tools: string[];
}
