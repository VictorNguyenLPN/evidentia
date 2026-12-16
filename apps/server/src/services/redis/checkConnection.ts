import { withTimeout } from 'es-toolkit';

import { createDedicatedRedisConnection } from './client';

export const checkRedisConnection = async (): Promise<boolean | null> => {
  const client = createDedicatedRedisConnection();
  if (!client) return null;
  try {
    return (await withTimeout(() => client.ping(), 2000)) === 'PONG';
  } catch {
    return false;
  } finally {
    client.disconnect();
  }
};
