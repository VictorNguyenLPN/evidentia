import { createHash } from 'node:crypto';

export type VentAdmission = 'accepted' | 'duplicate' | 'rate_limited';

export interface VentAdmitParams {
  fingerprint: string;
  limit: number;
  scopeKey: string;
}

export interface VentLedger {
  admit: (params: VentAdmitParams) => Promise<VentAdmission> | VentAdmission;
}

/** Minimal Redis command surface needed by the vent ledger. */
export interface VentRedisClient {
  eval: (script: string, numKeys: number, ...args: (number | string)[]) => Promise<unknown>;
}

const VENT_LEDGER_TTL_SECONDS = 3 * 24 * 60 * 60;

// Check-and-add in one round trip so parallel tool calls of one step cannot
// both slip under the cap.
const ADMIT_SCRIPT = `
if redis.call('SISMEMBER', KEYS[1], ARGV[1]) == 1 then return 'duplicate' end
if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 'rate_limited' end
redis.call('SADD', KEYS[1], ARGV[1])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 'accepted'
`;

const createFallbackMemoryLedger = (maxScopes = 1000): VentLedger => {
  const scopes = new Map<string, Set<string>>();

  return {
    admit: ({ fingerprint, limit, scopeKey }) => {
      const admitted = scopes.get(scopeKey) ?? new Set<string>();

      if (admitted.has(fingerprint)) return 'duplicate';
      if (admitted.size >= limit) return 'rate_limited';

      admitted.add(fingerprint);
      scopes.delete(scopeKey);
      scopes.set(scopeKey, admitted);

      if (scopes.size > maxScopes) scopes.delete(scopes.keys().next().value!);

      return 'accepted';
    },
  };
};

/**
 * Redis-backed ledger. Consecutive steps of one server run may execute on
 * different instances, so a per-process count cannot hold the per-run cap.
 * Falls back to an in-memory ledger when Redis errors, so a vent never fails
 * the tool call.
 */
export const createRedisVentLedger = (
  redis: VentRedisClient,
  fallback: VentLedger = createFallbackMemoryLedger(),
): VentLedger => ({
  admit: async (params) => {
    try {
      const result = await redis.eval(
        ADMIT_SCRIPT,
        1,
        `vent:ledger:${params.scopeKey}`,
        createHash('sha256').update(params.fingerprint).digest('hex'),
        params.limit,
        VENT_LEDGER_TTL_SECONDS,
      );
      if (result === 'accepted' || result === 'duplicate' || result === 'rate_limited') {
        // Mirror admissions so a Redis outage later in the run still sees them.
        if (result === 'accepted') await fallback.admit(params);
        return result;
      }
    } catch (error) {
      console.error('[vent] Redis ledger failed, falling back to memory:', error);
    }

    return fallback.admit(params);
  },
});
