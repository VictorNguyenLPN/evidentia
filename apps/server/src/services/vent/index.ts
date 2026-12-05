import type {
  VentLedger,
  VentParams,
  VentRejectionReason,
} from '@lobechat/builtin-tool-lobe-agent';
import {
  createMemoryVentLedger,
  getVentFingerprint,
  getVentScope,
  validateVentParams,
} from '@lobechat/builtin-tool-lobe-agent';

import {
  createRedisVentLedger as createRedisVentLedgerInternal,
  type VentRedisClient,
} from './redisLedger';

export { formatVentResultContent } from '@lobechat/builtin-tool-lobe-agent';
export type { VentRedisClient };

/** Input used by the vent service to record one report. */
export interface VentRecordInput {
  /** Stable agent id associated with the running agent. */
  agentId: string;
  /** Agent-declared vent payload. */
  input: VentParams;
  /** Runtime operation id when the vent is operation-scoped. */
  operationId?: string;
  /** Caller-provided tool-call id. */
  toolCallId?: string;
  /** Topic the vent belongs to. */
  topicId: string;
  /** Stable user id associated with the running agent. */
  userId: string;
}

export type VentRecordRejection = VentRejectionReason;

/** Result returned after one vent attempt. */
export interface VentResult {
  /** Optional rejection reason when nothing was recorded. */
  reason?: VentRecordRejection;
  /** Whether the vent was recorded. */
  recorded: boolean;
  /** Stable vent id built for recorded reports when available. */
  ventId?: string;
}

/** Vent recording service API consumed by the LobeAgent server runtime. */
export interface VentRuntimeService {
  recordVent: (input: VentRecordInput) => Promise<VentResult>;
}

/** Dependencies used by the pure vent recording service. */
export interface VentServiceDependencies {
  /** Tracks admitted vents per scope. Defaults to an in-memory ledger. */
  ledger?: VentLedger;
  /** Creates a stable tool-call id when the caller did not provide one. */
  nextToolCallId: () => string;
}

export const createRedisVentLedger = (
  redis: VentRedisClient,
  fallback: VentLedger = createMemoryVentLedger(),
): VentLedger => createRedisVentLedgerInternal(redis, fallback);

const buildVentId = (params: {
  agentId: string;
  scopeKey: string;
  toolCallId: string;
  userId: string;
}) => `vent:${params.userId}:${params.agentId}:${params.scopeKey}:${params.toolCallId}`;

/**
 * Creates a vent recording service.
 *
 * Use when:
 * - The LobeAgent server runtime needs a DI-friendly vent boundary
 * - Tests need deterministic tool-call ids and ledger state
 *
 * Expects:
 * - The durable record is the persisted vent tool-call message itself
 * - The ledger owns the per-run cap and same-content dedupe
 *
 * Returns:
 * - A service that accepts valid vents and never mutates user-facing resources
 */
export const createVentService = (deps: VentServiceDependencies): VentRuntimeService => {
  const ledger = deps.ledger ?? createMemoryVentLedger();

  return {
    recordVent: async (input): Promise<VentResult> => {
      const invalid = validateVentParams(input.input);
      if (invalid) return { recorded: false, reason: invalid };

      const scope = getVentScope(input)!;
      const admission = await ledger.admit({
        fingerprint: getVentFingerprint(input.input),
        limit: scope.limit,
        scopeKey: `${input.userId}:${input.agentId}:${scope.key}`,
      });

      if (admission !== 'accepted') return { recorded: false, reason: admission };

      return {
        recorded: true,
        ventId: buildVentId({
          agentId: input.agentId,
          scopeKey: scope.key,
          toolCallId: input.toolCallId ?? deps.nextToolCallId(),
          userId: input.userId,
        }),
      };
    },
  };
};
