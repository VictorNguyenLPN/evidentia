import { randomUUID } from 'node:crypto';

import { redisService } from '@/server/services/redis';

const SESSION_TTL_SECONDS = 5 * 60;
const FINALIZE_LOCK_TTL_SECONDS = 30;

export interface WechatQrSessionPayload {
  createdAt: number;
  qrcode: string;
  userId: string;
}

export const issueWechatQrSession = async (
  payload: Omit<WechatQrSessionPayload, 'createdAt'>,
): Promise<{ expiresAt: number; sessionId: string }> => {
  const sessionId = randomUUID().replaceAll('-', '');
  const createdAt = Date.now();
  const value: WechatQrSessionPayload = { ...payload, createdAt };

  await redisService.wechatQrSession.saveSession(sessionId, value, SESSION_TTL_SECONDS);

  return {
    expiresAt: createdAt + SESSION_TTL_SECONDS * 1000,
    sessionId,
  };
};

export const peekWechatQrSession = (
  sessionId: string,
  userId: string,
): Promise<WechatQrSessionPayload | null> =>
  redisService.wechatQrSession.peekSession<WechatQrSessionPayload>(
    sessionId,
    (payload) =>
      payload.userId === userId && !!payload.qrcode && Number.isFinite(payload.createdAt),
  );

/** Returns an ownership token, or null when another poll is finalizing. */
export const acquireWechatQrFinalizeLock = (sessionId: string): Promise<string | null> =>
  redisService.wechatQrSession.acquireFinalizeLock(sessionId, FINALIZE_LOCK_TTL_SECONDS);

export const releaseWechatQrFinalizeLock = (sessionId: string, token: string): Promise<void> =>
  redisService.wechatQrSession.releaseFinalizeLock(sessionId, token);

export const consumeWechatQrSession = (sessionId: string): Promise<void> =>
  redisService.wechatQrSession.consumeSession(sessionId);
