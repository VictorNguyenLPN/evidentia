import {
  classifyCliQuotaMessage,
  CLI_SERVER_THROTTLE_PATTERNS,
  CLI_USER_RATE_LIMIT_PATTERNS,
} from '../../errors/cliQuota';
import type { HeteroErrorKind } from '../../errors/specs';
import type { HeterogeneousRateLimitInfo, HeterogeneousTerminalErrorData } from '../../types';
import { asRecord, type ClaudeCompatibleAdapterProfile } from './profile';

/**
 * Transport-level failures: the connection dropped, stalled, or timed out
 * before the run could finish.
 */
const CLI_NETWORK_ERROR_PATTERNS = [
  /unable to connect to api/i,
  /\beconnreset\b/i,
  /\beconnrefused\b/i,
  /\bconnectionrefused\b/i,
  /\betimedout\b/i,
  /\benotfound\b/i,
  /connection closed mid-response/i,
  /socket connection was closed/i,
  /socket hang up/i,
  /stream idle timeout/i,
  /response stalled mid-stream/i,
  /request timed out/i,
] as const;

const CLI_OVERLOADED_PATTERNS = [
  /overloaded_error/i,
  /\boverloaded\b/i,
  /api error:\s*5\d\d\b/i,
  ...CLI_SERVER_THROTTLE_PATTERNS,
  ...CLI_NETWORK_ERROR_PATTERNS,
] as const;

const CC_INTERNAL_DIAGNOSTIC_PATTERN = /^\[ede_diagnostic\]/i;
const CLI_ABORTED_TERMINAL_REASONS = new Set(['aborted_streaming', 'aborted_tools']);

const CLI_TAIL_CLASSIFIERS: { kind: HeteroErrorKind; patterns: readonly RegExp[] }[] = [
  {
    kind: 'resume_thread_not_found',
    patterns: [/no conversation found with session id/i],
  },
  {
    kind: 'model_unavailable',
    patterns: [/is currently unavailable/i, /issue with the selected model/i],
  },
  {
    kind: 'unsupported_attachment',
    patterns: [/failed to decode image/i, /image format \w+ is not supported/i],
  },
  {
    kind: 'invalid_request',
    patterns: [/api error:\s*400\b/i, /string should match pattern/i],
  },
];

export const CC_SYNTHETIC_API_ERROR_PATTERN = /^API Error\b/;

const isUserQuotaRateLimit = (info?: HeterogeneousRateLimitInfo): boolean =>
  !!info && info.status === 'rejected' && (info.resetsAt != null || info.rateLimitType != null);

export const getCliResultMessage = (result: unknown): string | undefined => {
  if (typeof result === 'string') return result;
  if (
    result &&
    typeof result === 'object' &&
    'message' in result &&
    typeof result.message === 'string'
  ) {
    return result.message;
  }

  try {
    return result == null ? undefined : JSON.stringify(result);
  } catch {
    return undefined;
  }
};

const getCliResultErrors = (raw: any): string | undefined => {
  if (!Array.isArray(raw?.errors)) return undefined;

  const text = raw.errors
    .map((entry: unknown) => getCliResultMessage(entry))
    .filter((entry?: string): entry is string => !!entry?.trim())
    .filter((entry: string) => !CC_INTERNAL_DIAGNOSTIC_PATTERN.test(entry.trim()))
    .join('\n');

  return text || undefined;
};

const getPathValue = (raw: Record<string, unknown>, path: string[]): unknown => {
  let current: unknown = raw;
  for (const key of path) {
    const record = asRecord(current);
    if (!record || !(key in record)) return undefined;
    current = record[key];
  }
  return current;
};

const toFiniteNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
};

const pickNumber = (raw: Record<string, unknown>, paths: string[][]): number | undefined => {
  for (const path of paths) {
    const value = toFiniteNumber(getPathValue(raw, path));
    if (value !== undefined) return value;
  }
};

const pickString = (raw: Record<string, unknown>, paths: string[][]): string | undefined => {
  for (const path of paths) {
    const value = getPathValue(raw, path);
    if (typeof value === 'string' && value.trim()) return value;
  }
};

const getApiRetryError = (
  raw: Record<string, unknown>,
  errorStatus?: number,
): string | undefined => {
  const errorType = pickString(raw, [
    ['error', 'error', 'type'],
    ['error', 'type'],
    ['error_type'],
    ['errorType'],
    ['kind'],
    ['code'],
  ]);
  const message = pickString(raw, [
    ['error', 'error', 'message'],
    ['error', 'message'],
    ['message'],
    ['result'],
  ]);
  const errorText = errorType || message;

  if (
    errorStatus === 529 ||
    (!!errorText && CLI_OVERLOADED_PATTERNS.some((pattern) => pattern.test(errorText)))
  ) {
    return 'overloaded';
  }

  return errorText;
};

export const getApiRetryData = (
  rawValue: unknown,
  agentType: ClaudeCompatibleAdapterProfile['agentType'],
) => {
  const raw = asRecord(rawValue);
  if (!raw) {
    return { agentType };
  }

  const errorStatus = pickNumber(raw, [
    ['api_error_status'],
    ['apiErrorStatus'],
    ['status'],
    ['status_code'],
    ['statusCode'],
    ['error', 'status'],
    ['error', 'status_code'],
    ['error', 'statusCode'],
    ['error', 'code'],
    ['error', 'error', 'status'],
    ['error', 'error', 'status_code'],
    ['error', 'error', 'statusCode'],
    ['error', 'error', 'code'],
  ]);

  return {
    agentType,
    attempt: pickNumber(raw, [
      ['attempt'],
      ['retry_attempt'],
      ['retryAttempt'],
      ['retry', 'attempt'],
    ]),
    delayMs: pickNumber(raw, [
      ['delay_ms'],
      ['delayMs'],
      ['retry_delay_ms'],
      ['retryDelayMs'],
      ['retry_after_ms'],
      ['retryAfterMs'],
      ['retry', 'delay_ms'],
      ['retry', 'delayMs'],
    ]),
    error: getApiRetryError(raw, errorStatus),
    errorStatus,
    maxAttempts: pickNumber(raw, [
      ['max_attempts'],
      ['maxAttempts'],
      ['retry', 'max_attempts'],
      ['retry', 'maxAttempts'],
    ]),
    provider: typeof raw.provider === 'string' ? raw.provider : agentType,
  };
};

const getAuthRequiredTerminalError = (
  result: unknown,
  profile: ClaudeCompatibleAdapterProfile,
): HeterogeneousTerminalErrorData | undefined => {
  const rawMessage = getCliResultMessage(result);
  if (!rawMessage || !profile.authRequiredPatterns.some((pattern) => pattern.test(rawMessage))) {
    return;
  }

  return {
    agentType: profile.agentType,
    clearEchoedContent: true,
    code: 'auth_required',
    details: { kind: 'auth_required' satisfies HeteroErrorKind },
    docsUrl: profile.docsUrl,
    error: rawMessage,
    message: profile.authMessage,
    stderr: rawMessage,
  };
};

export const isAbortedResult = (raw: any): boolean =>
  CLI_ABORTED_TERMINAL_REASONS.has(raw?.terminal_reason) &&
  !getCliResultMessage(raw?.result) &&
  !getCliResultErrors(raw);

export const isEmptyTaskNotificationResult = (raw: any): boolean =>
  raw?.origin?.kind === 'task-notification' &&
  raw.num_turns === 0 &&
  !raw.is_error &&
  !getCliResultMessage(raw.result);

export const buildAbortedRuntimeEndData = (raw: any): Record<string, unknown> => ({
  kind: 'aborted' satisfies HeteroErrorKind,
  reason: 'interrupted',
  ...(typeof raw.num_turns === 'number' ? { numTurns: raw.num_turns } : {}),
  ...(typeof raw.subtype === 'string' ? { subtype: raw.subtype } : {}),
  terminalReason: raw.terminal_reason,
});

const getTailTerminalError = (
  result: unknown,
  agentType: ClaudeCompatibleAdapterProfile['agentType'],
): HeterogeneousTerminalErrorData | undefined => {
  const rawMessage = getCliResultMessage(result);
  if (!rawMessage) return;

  const entry = CLI_TAIL_CLASSIFIERS.find(({ patterns }) =>
    patterns.some((pattern) => pattern.test(rawMessage)),
  );
  if (!entry) return;

  return {
    agentType,
    code: entry.kind,
    details: { kind: entry.kind },
    error: rawMessage,
    message: rawMessage,
  };
};

const buildFallbackTerminalError = (
  raw: any,
  profile: ClaudeCompatibleAdapterProfile,
  streamedApiError?: string,
): HeterogeneousTerminalErrorData => {
  const subtype =
    typeof raw.subtype === 'string' && raw.subtype !== 'success' ? raw.subtype : undefined;
  const message =
    getCliResultMessage(raw.result) ||
    getCliResultErrors(raw) ||
    streamedApiError ||
    (subtype && profile.errorSubtypeMessages[subtype]) ||
    'Agent execution failed';

  const kind: HeteroErrorKind = subtype === 'error_max_turns' ? 'max_turns' : 'agent_failed';

  const details: Record<string, unknown> = {
    kind,
    ...(raw.api_error_status == null ? {} : { apiErrorStatus: raw.api_error_status }),
    ...(typeof raw.duration_ms === 'number' ? { durationMs: raw.duration_ms } : {}),
    ...(streamedApiError && streamedApiError !== message ? { lastApiError: streamedApiError } : {}),
    ...(typeof raw.num_turns === 'number' ? { numTurns: raw.num_turns } : {}),
    ...(typeof raw.session_id === 'string' ? { sessionId: raw.session_id } : {}),
    ...(subtype ? { subtype } : {}),
  };

  return {
    agentType: profile.agentType,
    ...(subtype ? { code: subtype } : {}),
    ...(Object.keys(details).length > 0 ? { details } : {}),
    error: message,
    message,
  };
};

export const toRateLimitInfo = (value: unknown): HeterogeneousRateLimitInfo | undefined => {
  if (!value || typeof value !== 'object') return;

  const raw = value as Record<string, unknown>;

  return {
    isUsingOverage: typeof raw.isUsingOverage === 'boolean' ? raw.isUsingOverage : undefined,
    overageDisabledReason:
      typeof raw.overageDisabledReason === 'string' ? raw.overageDisabledReason : undefined,
    overageStatus: typeof raw.overageStatus === 'string' ? raw.overageStatus : undefined,
    rateLimitType: typeof raw.rateLimitType === 'string' ? raw.rateLimitType : undefined,
    resetsAt: typeof raw.resetsAt === 'number' ? raw.resetsAt : undefined,
    status: typeof raw.status === 'string' ? raw.status : undefined,
  };
};

const getOverloadedTerminalError = (
  result: unknown,
  profile: ClaudeCompatibleAdapterProfile,
  apiErrorStatus?: unknown,
  rateLimitInfo?: HeterogeneousRateLimitInfo,
): HeterogeneousTerminalErrorData | undefined => {
  const rawMessage = getCliResultMessage(result);
  if (isUserQuotaRateLimit(rateLimitInfo)) return;
  if (apiErrorStatus === 401 || apiErrorStatus === 403) return;
  if (rawMessage && profile.authRequiredPatterns.some((pattern) => pattern.test(rawMessage)))
    return;

  const looksOverloaded =
    (typeof apiErrorStatus === 'number' && apiErrorStatus >= 500 && apiErrorStatus < 600) ||
    apiErrorStatus === 429 ||
    (!!rawMessage && CLI_OVERLOADED_PATTERNS.some((pattern) => pattern.test(rawMessage)));

  if (!looksOverloaded || !rawMessage) return;

  const kind: HeteroErrorKind = CLI_NETWORK_ERROR_PATTERNS.some((pattern) =>
    pattern.test(rawMessage),
  )
    ? 'network_drop'
    : CLI_SERVER_THROTTLE_PATTERNS.some((pattern) => pattern.test(rawMessage))
      ? 'server_throttle'
      : 'server_overloaded';

  return {
    agentType: profile.agentType,
    clearEchoedContent: true,
    code: 'overloaded',
    details: { kind },
    error: rawMessage,
    message: rawMessage,
    stderr: rawMessage,
  };
};

const getRateLimitTerminalError = (
  result: unknown,
  agentType: ClaudeCompatibleAdapterProfile['agentType'],
  rateLimitInfo?: HeterogeneousRateLimitInfo,
): HeterogeneousTerminalErrorData | undefined => {
  const rawMessage = getCliResultMessage(result);

  const looksLikeServerThrottle =
    !!rawMessage && CLI_SERVER_THROTTLE_PATTERNS.some((pattern) => pattern.test(rawMessage));
  const looksLikeUserLimit =
    isUserQuotaRateLimit(rateLimitInfo) ||
    (!!rawMessage &&
      !looksLikeServerThrottle &&
      CLI_USER_RATE_LIMIT_PATTERNS.some((pattern) => pattern.test(rawMessage)));

  if (!looksLikeUserLimit || !rawMessage) return;

  const kind: HeteroErrorKind = classifyCliQuotaMessage(rawMessage)?.kind ?? 'usage_limit';

  return {
    agentType,
    clearEchoedContent: true,
    code: 'rate_limit',
    details: { kind },
    error: rawMessage,
    message: rawMessage,
    rateLimitInfo,
    stderr: rawMessage,
  };
};

export const classifyTerminalError = (
  raw: any,
  profile: ClaudeCompatibleAdapterProfile,
  pendingRateLimitInfo: HeterogeneousRateLimitInfo | undefined,
  lastApiErrorText: string | undefined,
): HeterogeneousTerminalErrorData => {
  const classifiableResult =
    getCliResultMessage(raw.result) || getCliResultErrors(raw) || lastApiErrorText;

  const rateLimitError = profile.enableClaudeErrorClassifiers
    ? getRateLimitTerminalError(classifiableResult, profile.agentType, pendingRateLimitInfo)
    : undefined;

  return (
    rateLimitError ||
    (profile.enableClaudeErrorClassifiers
      ? getOverloadedTerminalError(
          classifiableResult,
          profile,
          raw.api_error_status,
          pendingRateLimitInfo,
        )
      : undefined) ||
    getAuthRequiredTerminalError(classifiableResult, profile) ||
    (profile.enableClaudeErrorClassifiers
      ? getTailTerminalError(classifiableResult, profile.agentType)
      : undefined) ||
    buildFallbackTerminalError(raw, profile, lastApiErrorText)
  );
};
