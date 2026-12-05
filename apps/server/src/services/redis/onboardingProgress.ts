import {
  createDedicatedRedisConnection,
  getDefaultRedisPrefix,
  isDefaultRedisAvailable,
} from './client';

const PROGRESS_CHANNEL_PREFIX = 'onboarding-generation-progress';

const progressChannel = (topicId: string) =>
  `${getDefaultRedisPrefix()}:${PROGRESS_CHANNEL_PREFIX}:${topicId}`;

export interface OnboardingProgressChannelSubscription {
  unsubscribe: () => Promise<void>;
}

/** Dedicated Pub/Sub transport for onboarding generation progress events. */
export const onboardingProgress = {
  isAvailable(): boolean {
    return isDefaultRedisAvailable();
  },

  async publish(topicId: string, payload: string): Promise<void> {
    if (!isDefaultRedisAvailable()) return;

    let redis: ReturnType<typeof createDedicatedRedisConnection> = null;
    try {
      redis = createDedicatedRedisConnection();
      if (!redis) return;

      await redis.connect();
      await redis.publish(progressChannel(topicId), payload);
    } catch (error) {
      console.error('[onboardingProgress] Failed to publish workflow progress', error);
    } finally {
      if (redis) await redis.quit().catch(() => undefined);
    }
  },

  async subscribe(
    topicId: string,
    onMessage: (rawMessage: string) => void,
  ): Promise<OnboardingProgressChannelSubscription | undefined> {
    if (!isDefaultRedisAvailable()) return undefined;

    const redis = createDedicatedRedisConnection();
    if (!redis) return undefined;

    const channel = progressChannel(topicId);
    const handleMessage = (receivedChannel: string, message: string) => {
      if (receivedChannel === channel) onMessage(message);
    };

    try {
      await redis.connect();
      redis.on('message', handleMessage);
      await redis.subscribe(channel);
    } catch (error) {
      await redis.quit().catch(() => undefined);
      console.error('[onboardingProgress] Failed to subscribe to workflow progress', error);
      return undefined;
    }

    return {
      unsubscribe: async () => {
        redis.removeListener('message', handleMessage);
        await redis.unsubscribe(channel).catch(() => undefined);
        await redis.quit().catch(() => undefined);
      },
    };
  },
};
