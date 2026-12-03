import type { GoalTickResult } from '@lobechat/types';

import { getTrpcClient } from '../../api/client';
import { resolveAppUrlBuilder } from '../task/url';
import { goalReads } from './reads';

/** `--variant mechanism=replica,swr` → one axis and its values. */
export const parseVariant = (raw: string) => {
  const separator = raw.indexOf('=');
  const axis = separator > 0 ? raw.slice(0, separator).trim() : '';
  const values = (separator > 0 ? raw.slice(separator + 1) : '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (!axis || !values.length) throw new Error(`--variant expects axis=value1,value2; got ${raw}`);
  return { axis, values };
};

export const terminalOutcomes = new Set(['achieved', 'waiting_human', 'no_progress', 'failed']);

/** Backoff bounds for a transient `goal tick` failure. */
export const TICK_RETRY_BASE_MS = 1000;
export const TICK_RETRY_MAX_MS = 30_000;

/**
 * tRPC codes that are a verdict about the REQUEST, not about the trip to the
 * server: retrying them just reproduces the same answer. Everything else —
 * including a transport failure that never reached tRPC — is treated as a blip
 * worth surviving, because `goal run` is meant to be left unattended for hours
 * and a dropped socket must not end the run half-way.
 */
const fatalTickCodes = new Set([
  'BAD_REQUEST',
  'CONFLICT',
  'FORBIDDEN',
  'NOT_FOUND',
  'PARSE_ERROR',
  'UNAUTHORIZED',
]);

const trpcErrorCode = (error: unknown): string | undefined => {
  const value = error as { data?: { code?: string }; shape?: { data?: { code?: string } } };
  return value?.data?.code ?? value?.shape?.data?.code;
};

/**
 * A transport-level failure (`fetch failed`, ECONNRESET, a 502 from a proxy)
 * carries no tRPC envelope at all, so the ABSENCE of a code is the signal that
 * the request never got a verdict. Erring towards retry keeps an unrecognised
 * error shape from killing a multi-hour run.
 */
const isRetryableTickError = (error: unknown) => {
  const code = trpcErrorCode(error);
  return code === undefined || !fatalTickCodes.has(code);
};

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Run one coordinator tick, riding out transient failures until `retryWindowMs`
 * of CONSECUTIVE failure has elapsed. The window is wall-clock rather than an
 * attempt count so a long outage is survivable without making the backoff
 * pointlessly aggressive; each delay is also clamped to what's left of the
 * window so the command never sleeps past its own budget (and so a tiny window
 * stays fast instead of blocking on the first 1s backoff).
 */
export const tickWithRetry = async <T>(
  tick: () => Promise<T>,
  retryWindowMs: number,
  onRetry: (error: unknown, delayMs: number) => void,
): Promise<T> => {
  const deadline = Date.now() + retryWindowMs;
  for (let attempt = 0; ; attempt++) {
    try {
      return await tick();
    } catch (error) {
      const remaining = deadline - Date.now();
      if (!isRetryableTickError(error) || remaining <= 0) throw error;
      const delay = Math.min(TICK_RETRY_BASE_MS * 2 ** attempt, TICK_RETRY_MAX_MS, remaining);
      onRetry(error, delay);
      await sleep(delay);
    }
  }
};

export interface GoalRunTickResult extends GoalTickResult {
  pollCount?: number;
  waitedMs?: number;
}

export const isSameWaitingState = (
  previous: GoalRunTickResult | undefined,
  current: GoalTickResult,
) =>
  previous?.outcome === 'waiting_external' &&
  current.outcome === 'waiting_external' &&
  previous.message === current.message &&
  previous.nodeId === current.nodeId &&
  previous.taskId === current.taskId;

/** Recent events `lh goal state` shows unless a caller asks for another count. */
export const GOAL_EVENT_TAIL_DEFAULT = 10;

/**
 * A one-line reading of each admission code the server can return.
 *
 * Keyed by code, not by message: the server deliberately folds several causes
 * ("the turn was consumed", "its run ended", "the graph moved") into the single
 * `Stale planning input` message, so the message alone cannot say which
 * precondition failed — which is exactly what the CLI is here to surface.
 */
export const admissionHint: Record<string, string> = {
  acceptance_escalate_only:
    'a failed Goal acceptance can only be escalated — it cannot be superseded by new work',
  budget_exhausted: 'a budget bound is reached (rounds, cost or deadline)',
  consumed: 'this turn was already settled; its plan cannot be submitted again',
  duplicate:
    'a plan is already recorded for this turn; submitting again returns that receipt unchanged',
  existing_work: 'unfinished work must be delivered before planning or verifying',
  inactive: 'the Goal is not in an active state (planning or running)',
  operation_mismatch: 'the token does not speak for the operation bound to this Goal',
  pending_decision: 'a decision gate is still waiting on an answer',
  release_turn_only:
    'this turn was handed a batch release; answer with release, or escalate without ask for the owner',
  release_unsolicited: 'release only answers a batch release handed to this turn',
  revise_turn_only:
    'this turn was handed the batch plan to rewrite; answer with revise_plan (the full revised recipe)',
  revise_unsolicited: 'revise_plan only answers a batch plan handed to this turn to rewrite',
  review_changed: 'task review feedback changed after this turn started',
  stale_input: 'the graph moved after this turn started, so the plan would apply to stale input',
  started_from_draft:
    'the Goal was started from its draft, which settled this turn; the next turn plans further work',
  turn_owner: 'this Goal has no matching planning turn',
  turn_settled: "this turn's run is no longer running",
  wait_unsettled: 'unfinished work must be settled before waiting',
  wait_until_past: 'the wait deadline is already in the past',
};

export const toIso = (value: Date | string) =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

export const shortHash = (hash?: string | null) => (hash ? `${hash.slice(0, 12)}…` : '—');

/** The same comparison without color, for a message that is not a console line. */
const compareHashPlain = (recorded: string | null, current?: string) => {
  if (!current) return 'unavailable';
  if (!recorded) return `${shortHash(current)} (no receipt)`;
  return current === recorded
    ? `${shortHash(current)} matches receipt`
    : `${shortHash(recorded)} → ${shortHash(current)} MOVED`;
};

/**
 * The plan shape `goal.planContext` accepts, read off the client so the two
 * cannot drift. A refused `lh goal plan` re-reads the admission with the plan it
 * just submitted: four guards (`existing_work`, `acceptance_escalate_only`,
 * `wait_unsettled`, `wait_until_past`) only fire when a plan is present, so
 * omitting it would report `ok` and explain nothing.
 */
export type PlanInput = NonNullable<
  Parameters<Awaited<ReturnType<typeof getTrpcClient>>['goal']['planContext']['query']>[0]['plan']
>;

/**
 * Explain a refused `lh goal plan` from the server's own admission, so an
 * operator does not have to re-derive it from the graph. Best-effort: a
 * diagnostic that itself fails must never replace the real error.
 */
export async function explainPlanRefusal(
  id: string,
  options: { operation?: string; plan?: PlanInput; token?: string },
): Promise<string | undefined> {
  try {
    const reads = await goalReads();
    const { data } = await reads.planContext.query({
      id,
      operationId: options.operation ?? process.env.LOBEHUB_OPERATION_ID,
      plan: options.plan,
      token: options.token,
    });
    if (data.admission.ok) return undefined;
    const lines = [`Refused (${data.admission.code}): ${admissionHint[data.admission.code] ?? ''}`];
    if (data.admission.message) lines.push(`  ${data.admission.message}`);
    if (data.turn) {
      lines.push(
        `  turn #${data.turn.turns} started ${data.turn.startedAt} · consumed ${data.turn.consumed} · run ${
          data.turn.opStatus ?? 'n/a'
        }`,
      );
      lines.push(`  snapshot ${compareHashPlain(data.snapshot.recorded, data.snapshot.current)}`);
      lines.push(`  review   ${compareHashPlain(data.review.recorded, data.review.current)}`);
    }
    lines.push(`  Inspect with: lh goal state ${id}`);
    return lines.join('\n');
  } catch {
    return undefined;
  }
}

/**
 * Builds goal page links. Best-effort: a read must not fail over a link, and an
 * operation-token run may be refused the workspace lookup behind it.
 */
export const goalUrlBuilder = async () => {
  try {
    const buildUrl = await resolveAppUrlBuilder(await getTrpcClient());
    return (id: string) => buildUrl(`/goal/${encodeURIComponent(id)}`);
  } catch {
    return () => undefined;
  }
};
