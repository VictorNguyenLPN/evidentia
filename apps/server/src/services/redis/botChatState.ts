import debug from 'debug';
import type Redis from 'ioredis';

import { getRawRuntimeRedisClient } from './client';

const log = debug('lobe-server:redis:bot-chat-state');

const WEBHOOK_RECONCILE_KEY_PREFIX = 'bot:webhook-reconcile';

const sharedStateProxies = new WeakMap<Redis, Redis>();

/**
 * Each `createIoRedisState()` call attaches an `'error'` listener to the passed client; suppress
 * duplicate `'error'` listener registrations on a shared Redis instance while preserving the first.
 */
const getSharedStateClient = (redisClient: Redis): Redis => {
  if (typeof redisClient.on !== 'function') return redisClient;

  const existing = sharedStateProxies.get(redisClient);
  if (existing) return existing;

  let errorListenerRegistered = false;
  const proxy = new Proxy(redisClient, {
    get(target, prop, receiver) {
      if (prop === 'on') {
        return (event: string, listener: (...args: unknown[]) => void) => {
          if (event === 'error') {
            if (errorListenerRegistered) return target;
            errorListenerRegistered = true;
          }
          return target.on(event, listener);
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  sharedStateProxies.set(redisClient, proxy);
  return proxy;
};

/** Shared Chat SDK Redis state adapter factory and webhook reconcile cooldown fence. */
export const botChatState = {
  async createStateAdapter(options?: { keyPrefix?: string; logger?: unknown }): Promise<unknown> {
    const redisClient = getRawRuntimeRedisClient();
    if (!redisClient) return undefined;

    // Lazy-load `@chat-adapter/state-ioredis` so importing `services/redis` never pulls `'chat'`.
    const { createIoRedisState } = await import('@chat-adapter/state-ioredis');
    return createIoRedisState({
      client: getSharedStateClient(redisClient),
      ...(options?.keyPrefix ? { keyPrefix: options.keyPrefix } : {}),
      ...(options?.logger !== undefined ? { logger: options.logger as any } : {}),
    });
  },

  async claimWebhookReconcileSlot(runtimeKey: string, cooldownMs: number): Promise<boolean | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    try {
      const result = await redis.set(
        `${WEBHOOK_RECONCILE_KEY_PREFIX}:${runtimeKey}`,
        '1',
        'EX',
        Math.ceil(cooldownMs / 1000),
        'NX',
      );
      return result === 'OK';
    } catch (error) {
      log('webhook reconcile throttle: redis unavailable, using in-memory cooldown: %O', error);
      return null;
    }
  },
};
