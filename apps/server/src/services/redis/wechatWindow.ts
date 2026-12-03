import {
  consumeSendCredits,
  type ConsumeSendCreditsResult,
  drainPendingPushes,
  type DrainPendingResult,
  enqueuePendingPush,
  peekWindow,
  recordInboundToken,
  WECHAT_WINDOW_MAX_SENDS,
  wechatLegacyTokenKey,
  type WechatPendingPush,
  wechatPendingPushKey,
  type WechatSendWindow,
  wechatWindowKey,
  type WechatWindowRedis,
} from '@/server/services/bot/platforms/wechat/contextWindowStore';

import { getRawRuntimeRedisClient } from './client';

const getWindowRedis = (): WechatWindowRedis | null =>
  getRawRuntimeRedisClient() as WechatWindowRedis | null;

/** WeChat iLink send-window bookkeeping, proactive push queue, and account cleanup. */
export const wechatWindow = {
  isAvailable(): boolean {
    return getWindowRedis() !== null;
  },

  async consumeSendCredits(
    applicationId: string,
    userId: string,
    count: number,
    options?: { allowOverdraft?: boolean },
  ): Promise<ConsumeSendCreditsResult> {
    const redis = getWindowRedis();
    if (!redis) return { status: 'missing' };
    return consumeSendCredits(redis, applicationId, userId, count, options);
  },

  async recordInboundToken(applicationId: string, userId: string, token: string): Promise<boolean> {
    const redis = getWindowRedis();
    if (!redis) return false;
    await recordInboundToken(redis, applicationId, userId, token);
    return true;
  },

  async peekWindow(applicationId: string, userId: string): Promise<WechatSendWindow | null> {
    const redis = getWindowRedis();
    if (!redis) return null;
    return peekWindow(redis, applicationId, userId);
  },

  async getStatus(applicationId: string, userId: string) {
    const redis = getWindowRedis();
    if (!redis) return null;

    const sendWindow = await peekWindow(redis, applicationId, userId);
    const [queued, ttl] = await Promise.all([
      redis.llen(wechatPendingPushKey(applicationId, userId)),
      sendWindow ? redis.ttl(wechatWindowKey(applicationId, userId)) : Promise.resolve(-1),
    ]);

    return { maxSends: WECHAT_WINDOW_MAX_SENDS, queued, sendWindow, ttl };
  },

  async enqueuePendingPush(
    applicationId: string,
    userId: string,
    payload: WechatPendingPush,
  ): Promise<number | null> {
    const redis = getWindowRedis();
    if (!redis) return null;
    return enqueuePendingPush(redis, applicationId, userId, payload);
  },

  async drainPendingPushes(
    applicationId: string,
    userId: string,
    send: (payload: WechatPendingPush) => Promise<'sent' | 'stop' | { requeue: WechatPendingPush }>,
  ): Promise<DrainPendingResult | null> {
    const redis = getWindowRedis();
    if (!redis) return null;
    return drainPendingPushes(redis, applicationId, userId, send);
  },

  async getLegacyContextToken(applicationId: string, userId: string): Promise<string | null> {
    const redis = getWindowRedis();
    if (!redis) return null;
    return redis.get(wechatLegacyTokenKey(applicationId, userId));
  },

  async clearAccount(applicationId: string, tenantId: string): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    await redis.del(
      wechatLegacyTokenKey(applicationId, tenantId),
      wechatWindowKey(applicationId, tenantId),
      wechatPendingPushKey(applicationId, tenantId),
    );
  },
};
