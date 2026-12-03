import { getHeterogeneousAgentConfigOrThrow } from '../../config';

/**
 * Tool name CC sees for the LobeHub-hosted MCP `ask_user_question` server.
 * Source of truth lives in `../../askUser/constants.ts`; replicated here as a
 * literal so the adapter compiles in browser bundles without dragging in
 * any of the askUser package's runtime (node:http, MCP SDK, etc.) by
 * accident. Keep in sync.
 */
export const ASK_USER_MCP_TOOL_NAME = 'mcp__lobe_cc__ask_user_question';

/**
 * apiName the adapter rewrites the MCP tool to so the renderer routes on
 * a stable key, not the wire-prefixed MCP name. Source of truth same as
 * above.
 */
export const ASK_USER_API_NAME = 'askUserQuestion';

/**
 * `system init` tags the model id with a beta marker (`claude-opus-4-8[1m]`)
 * that no other event — and no model-bank entry — uses. Strip it so the id the
 * run opens with is the same canonical one `turn_metadata` later confirms;
 * otherwise the assistant renders the tagged id until the first turn ends.
 *
 * Sliced rather than matched: an unanchored `/\[[^\]]*\]$/` rescans from every
 * start offset, which is quadratic on a `[[[[…` input (CodeQL flags it).
 */
export const stripModelBetaMarker = (model?: string) => {
  if (!model?.endsWith(']')) return model;
  const markerStart = model.lastIndexOf('[');
  return markerStart === -1 ? model : model.slice(0, markerStart);
};

export const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const CLAUDE_CODE_CLI_INSTALL_DOCS_URL =
  getHeterogeneousAgentConfigOrThrow('claude-code').auth.docsUrl;

const CLI_AUTH_REQUIRED_PATTERNS = [
  /failed to authenticate/i,
  /invalid authentication credentials/i,
  /authentication[_ ]error/i,
  /not authenticated/i,
  // CC's phrasing when the resolved profile (e.g. an isolated CLAUDE_CONFIG_DIR)
  // simply has no login at all, as opposed to a rejected credential.
  /not logged in/i,
  /please run \/login/i,
  /\bunauthorized\b/i,
  /\b401\b/,
] as const;

export interface ClaudeCompatibleAdapterProfile {
  agentType: 'claude-code' | 'codebuddy';
  /**
   * Claude reuses one message.id across every content block in an LLM turn, so
   * an id change is a turn boundary. CodeBuddy instead assigns independent
   * ids to its reasoning item and assistant text item; those ids must stay in
   * the model-response turn opened by stream_event:message_start (or, in batch
   * mode, until a tool_result asks the model to continue).
   */
  assistantMessageIdsDefineTurns: boolean;
  authMessage: string;
  authRequiredPatterns: readonly RegExp[];
  docsUrl: string;
  enableClaudeErrorClassifiers: boolean;
  enableClaudeTaskState: boolean;
  errorSubtypeMessages: Record<string, string>;
  ignoreDuplicateInit: boolean;
}

const CLI_ERROR_SUBTYPE_MESSAGES: Record<string, string> = {
  error_during_execution: 'Claude Code hit an error mid-run and exited without reporting a reason.',
  error_max_turns: 'Claude Code stopped after reaching its maximum number of turns for this run.',
};

export const CLAUDE_CODE_ADAPTER_PROFILE: ClaudeCompatibleAdapterProfile = {
  agentType: 'claude-code',
  assistantMessageIdsDefineTurns: true,
  authMessage:
    'Claude Code could not authenticate. Sign in again or refresh its credentials, then retry.',
  authRequiredPatterns: CLI_AUTH_REQUIRED_PATTERNS,
  docsUrl: CLAUDE_CODE_CLI_INSTALL_DOCS_URL,
  enableClaudeErrorClassifiers: true,
  enableClaudeTaskState: true,
  errorSubtypeMessages: CLI_ERROR_SUBTYPE_MESSAGES,
  ignoreDuplicateInit: false,
};

export interface ClaudeCodeAdapterOptions {
  /**
   * CLI print-mode treats `result` as the end of the whole process. The Agent
   * SDK streaming transport can emit multiple `result` messages from one Query,
   * so runtime completion must be emitted by the transport when the Query closes.
   */
  runtimeEndStrategy?: 'on-result' | 'on-transport-close';
  /**
   * Background Bash tasks may have no intermediate callback turns: the first
   * model turn starts the task, and the next model turn is triggered only after
   * `task_notification`. Treat that final turn as a task-completion signal.
   */
  signalBackgroundTaskCompletion?: boolean;
}

export const DEFAULT_ADAPTER_OPTIONS: Required<ClaudeCodeAdapterOptions> = {
  runtimeEndStrategy: 'on-result',
  signalBackgroundTaskCompletion: false,
};
