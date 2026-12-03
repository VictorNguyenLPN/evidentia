import { randomUUID } from 'node:crypto';

import debug from 'debug';

import { redisService } from '@/server/services/redis';

const log = debug('lobe-server:messenger:oauth-state');

const STATE_TTL_SECONDS = 600; // 10 minutes — Slack OAuth flow is interactive but quick

export interface OAuthStatePayload {
  /** LobeHub user who clicked "Connect Slack". Persisted on the install row. */
  lobeUserId: string;
  /** Where to send the user after the callback finishes (relative path). */
  returnTo?: string;
  /** Issuance timestamp (ms epoch) for diagnostics. */
  ts: number;
}

/**
 * Issue a single-use OAuth state token bound to the LobeHub user who
 * initiated the install. Returns the opaque `state` string the caller passes
 * to Slack's authorize URL — Slack echoes it back in the callback.
 *
 * Same Redis-backed single-use pattern as `linkTokenStore` so the security
 * properties (TTL expiry, GETDEL on consume, no replay) are familiar.
 */
export const issueOAuthState = async (payload: Omit<OAuthStatePayload, 'ts'>): Promise<string> => {
  const state = randomUUID().replaceAll('-', '');
  const value: OAuthStatePayload = { ...payload, ts: Date.now() };

  await redisService.messengerOAuth.saveSlackState(state, value);
  log('issueOAuthState: issued state for user=%s ttl=%ds', payload.lobeUserId, STATE_TTL_SECONDS);
  return state;
};

/**
 * Atomically read + delete the state. Replay is impossible after the first
 * consume — the Redis key is gone. Returns null if the state is invalid /
 * expired / already consumed.
 */
export const consumeOAuthState = (state: string): Promise<OAuthStatePayload | null> =>
  redisService.messengerOAuth.consumeSlackState<OAuthStatePayload>(state);
