import {
  createLlmRelayStore,
  type LlmRelayRedis,
} from '@/server/modules/AgentRuntime/llmRelay/storeOps';

import { getRawRuntimeRedisClient } from './client';

/** LLM relay payload, stream upload and cancellation state in Redis. */
export const llmRelay = createLlmRelayStore(
  () => getRawRuntimeRedisClient() as unknown as LlmRelayRedis | null,
);
