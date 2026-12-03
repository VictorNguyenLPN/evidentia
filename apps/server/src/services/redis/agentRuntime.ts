import { getRawRuntimeRedisClient } from './client';

/** Availability check for shared agent runtime Redis backing stores. */
export const agentRuntime = {
  isAvailable(): boolean {
    return getRawRuntimeRedisClient() !== null;
  },
};
