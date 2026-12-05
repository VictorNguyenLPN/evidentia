export const LLM_RELAY_STREAM_MAXLEN = 5000;

export const LLM_RELAY_KEY_GRACE_MS = 60_000;

export const llmRelayKeys = {
  bytes: (callId: string) => `llm_relay:bytes:${callId}`,
  cancel: (callId: string) => `llm_relay:cancel:${callId}`,
  lease: (callId: string) => `llm_relay:lease:${callId}`,
  open: (callId: string) => `llm_relay:open:${callId}`,
  payload: (callId: string) => `llm_relay:payload:${callId}`,
  stream: (callId: string) => `llm_relay:stream:${callId}`,
};

export interface LlmRelayRedisMulti {
  del: (...keys: string[]) => LlmRelayRedisMulti;
  exec: () => Promise<unknown>;
  get: (key: string) => LlmRelayRedisMulti;
  pexpire: (key: string, ms: number) => LlmRelayRedisMulti;
  set: (...args: any[]) => LlmRelayRedisMulti;
  xadd: (...args: any[]) => LlmRelayRedisMulti;
}

/** Structural Redis contract used by LLM relay transport and handlers. */
export interface LlmRelayRedis {
  del: (...keys: string[]) => Promise<unknown>;
  disconnect: () => void;
  duplicate: () => LlmRelayRedis;
  get: (key: string) => Promise<string | null>;
  incrby: (key: string, value: number) => Promise<number>;
  multi: () => LlmRelayRedisMulti;
  pexpire: (key: string, ms: number) => Promise<unknown>;
  pttl: (key: string) => Promise<number>;
  set: (...args: any[]) => Promise<unknown>;
  xread: (...args: any[]) => Promise<unknown>;
}

export interface LlmRelayStreamReader {
  close: () => void;
  read: (
    lastStreamId: string,
    blockMs: number,
    count: number,
  ) => Promise<[string, [string, string[]][]][] | null>;
}

export type AppendLlmRelayChunkBatchResult =
  | { cancelled: boolean; kind: 'ok' }
  | { holder: string | null; kind: 'claimed_elsewhere' }
  | { kind: 'too_large' }
  | { kind: 'unavailable' };

export interface LlmRelayStore {
  appendChunkBatch: (params: {
    callId: string;
    clientId: string;
    maxCallBytes: number;
    seq: number;
    serializedBatch: string;
  }) => Promise<AppendLlmRelayChunkBatchResult>;
  closeCall: (callId: string) => Promise<void>;
  createStreamReader: (callId: string) => LlmRelayStreamReader | null;
  getOpenOwner: (callId: string) => Promise<string | null | undefined>;
  getPayload: (callId: string) => Promise<string | null | undefined>;
  isAvailable: () => boolean;
  markCancelled: (callId: string, reason: string, ttlMs: number) => Promise<void>;
  openCall: (params: {
    callId: string;
    serializedPayload: string;
    ttlMs: number;
    userId: string;
  }) => Promise<boolean>;
}

export const createLlmRelayStore = (getRedis: () => LlmRelayRedis | null): LlmRelayStore => ({
  isAvailable() {
    return getRedis() !== null;
  },

  async getOpenOwner(callId) {
    const redis = getRedis();
    if (!redis) return undefined;
    return redis.get(llmRelayKeys.open(callId));
  },

  async getPayload(callId) {
    const redis = getRedis();
    if (!redis) return undefined;
    return redis.get(llmRelayKeys.payload(callId));
  },

  async appendChunkBatch({ callId, clientId, maxCallBytes, seq, serializedBatch }) {
    const redis = getRedis();
    if (!redis) return { kind: 'unavailable' };

    const ttlMs = Math.max(await redis.pttl(llmRelayKeys.open(callId)), 0) + LLM_RELAY_KEY_GRACE_MS;

    await redis.set(llmRelayKeys.lease(callId), clientId, 'PX', ttlMs, 'NX');
    const holder = await redis.get(llmRelayKeys.lease(callId));
    if (holder !== clientId) {
      return { holder, kind: 'claimed_elsewhere' };
    }

    const total = await redis.incrby(
      llmRelayKeys.bytes(callId),
      Buffer.byteLength(serializedBatch),
    );
    await redis.pexpire(llmRelayKeys.bytes(callId), ttlMs);
    if (total > maxCallBytes) return { kind: 'too_large' };

    const [[, cancelled]] = (await redis
      .multi()
      .get(llmRelayKeys.cancel(callId))
      .xadd(
        llmRelayKeys.stream(callId),
        'MAXLEN',
        '~',
        LLM_RELAY_STREAM_MAXLEN,
        '*',
        'seq',
        String(seq),
        'body',
        serializedBatch,
      )
      .pexpire(llmRelayKeys.stream(callId), ttlMs)
      .exec()) as [[Error | null, string | null], ...unknown[]];

    return { cancelled: Boolean(cancelled), kind: 'ok' };
  },

  async openCall({ callId, serializedPayload, ttlMs, userId }) {
    const redis = getRedis();
    if (!redis) return false;

    await redis
      .multi()
      .del(
        llmRelayKeys.bytes(callId),
        llmRelayKeys.cancel(callId),
        llmRelayKeys.lease(callId),
        llmRelayKeys.stream(callId),
      )
      .set(llmRelayKeys.payload(callId), serializedPayload, 'PX', ttlMs)
      .set(llmRelayKeys.open(callId), userId, 'PX', ttlMs)
      .exec();

    return true;
  },

  async markCancelled(callId, reason, ttlMs) {
    const redis = getRedis();
    if (!redis) return;
    await redis.set(llmRelayKeys.cancel(callId), reason, 'PX', ttlMs);
  },

  async closeCall(callId) {
    const redis = getRedis();
    if (!redis) return;
    await redis
      .multi()
      .del(llmRelayKeys.open(callId), llmRelayKeys.payload(callId))
      .pexpire(llmRelayKeys.stream(callId), LLM_RELAY_KEY_GRACE_MS)
      .exec();
  },

  createStreamReader(callId) {
    const redis = getRedis();
    if (!redis) return null;

    const conn = redis.duplicate();
    const streamKey = llmRelayKeys.stream(callId);
    return {
      close: () => conn.disconnect(),
      read: (lastStreamId, blockMs, count) =>
        conn.xread('COUNT', count, 'BLOCK', blockMs, 'STREAMS', streamKey, lastStreamId) as Promise<
          [string, [string, string[]][]][] | null
        >,
    };
  },
});
