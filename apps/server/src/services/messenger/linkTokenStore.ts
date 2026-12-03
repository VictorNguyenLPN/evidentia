import { randomUUID } from 'node:crypto';

import debug from 'debug';

import { getMessengerLinkTokenTtl, type MessengerPlatform } from '@/config/messenger';
import { redisService } from '@/server/services/redis';

const log = debug('lobe-server:messenger:link-token');

/** Lower-cased random token used as the URL `random_id` query param. */
export type LinkToken = string;

export interface LinkTokenPayload {
  createdAt: number;
  platform: MessengerPlatform;
  platformUserId: string;
  /** Best-effort display name shown on the verify-im confirm screen. */
  platformUsername?: string;
  /**
   * Per-tenant install id this link belongs to. Slack `team_id` (or
   * `enterprise_id` for Grid org installs) — written into
   * `messenger_account_links.tenant_id` on confirm so the router knows which
   * workspace's bot to dispatch to. Empty / undefined for global-bot
   * platforms (Telegram).
   */
  tenantId?: string;
  /**
   * Human-readable workspace / tenant name (e.g. `"Acme Inc"`) so the
   * verify-im page can render "Linking <user> in **Acme Inc** workspace"
   * without a server-side `team.info` round-trip.
   */
  tenantName?: string;
}

export interface ConsumedLinkTokenMarker {
  consumedAt: number;
  platform: MessengerPlatform;
  tenantId?: string;
}

/**
 * Issue a one-shot link token bound to a platform user. If a live token already
 * exists for the same `(platform, platformUserId)`, return it instead of
 * minting a new one.
 */
export const issueLinkToken = async (
  payload: Omit<LinkTokenPayload, 'createdAt'>,
): Promise<LinkToken> => {
  const existing = await redisService.messengerLinkToken.findReusableToken(
    payload.platform,
    payload.platformUserId,
  );
  if (existing) {
    log(
      'issueLinkToken: reusing existing token for %s:%s',
      payload.platform,
      payload.platformUserId,
    );
    return existing;
  }

  const ttlSeconds = getMessengerLinkTokenTtl();
  const token = randomUUID().replaceAll('-', '');
  const value: LinkTokenPayload = { ...payload, createdAt: Date.now() };

  await redisService.messengerLinkToken.saveIssuedToken({
    payload: value,
    platform: payload.platform,
    platformUserId: payload.platformUserId,
    token,
    ttlSeconds,
  });

  log(
    'issueLinkToken: issued token for %s:%s ttl=%ds',
    payload.platform,
    payload.platformUserId,
    ttlSeconds,
  );
  return token;
};

export const peekLinkToken = (token: LinkToken): Promise<LinkTokenPayload | null> =>
  redisService.messengerLinkToken.peekToken<LinkTokenPayload>(token);

export const consumeLinkToken = (token: LinkToken): Promise<LinkTokenPayload | null> =>
  redisService.messengerLinkToken.consumeToken<LinkTokenPayload>(token);

/**
 * Read the "consumed" marker for a token. Returns null when the token was
 * never consumed (or the marker has itself expired). Used by the verify-im
 * peek endpoint to tell the user whether their binding already succeeded.
 */
export const peekConsumedLinkToken = (token: LinkToken): Promise<ConsumedLinkTokenMarker | null> =>
  redisService.messengerLinkToken.peekConsumedMarker<ConsumedLinkTokenMarker>(token);

// ---------------------------------------------------------------------------
// Web-initiated link codes.
//
// The link token above is minted by the IM side (the bot learns a platform
// user id first, the web page binds it). Carrier platforms (Linq iMessage /
// SMS) run the other way round: the signed-in web user asks for a code, then
// texts it from their phone to a shared pool number. The inbound sender is the
// identity being linked, so the code has to remember the LobeHub side instead.
// ---------------------------------------------------------------------------

/** One-time code a person sends from the IM side, e.g. `LH-7Q2M4XKP`. */
export type LinkCode = string;

export interface LinkCodePayload {
  /** Agent the first inbound message lands on once the link exists. */
  activeAgentId: string | null;
  createdAt: number;
  platform: MessengerPlatform;
  /** Opaque id the web page polls; never reveals the code itself. */
  pollId: string;
  userId: string;
  workspaceId: string | null;
}

export type LinkCodePollStatus =
  | { status: 'pending' }
  | { linkedAt: number; platformUserId: string; status: 'linked' }
  | { reason: 'already_linked_to_other' | 'unlink_before_relink'; status: 'failed' };

interface LinkCodePollRecord {
  code: LinkCode;
  platform: MessengerPlatform;
  result: LinkCodePollStatus;
  userId: string;
}

/**
 * Issue (or reuse) a link code for a signed-in user. `mintCode` is injected so
 * each platform keeps its own code format — Linq codes are `LH-` prefixed so
 * they survive being embedded in an arbitrary message body.
 *
 * A live code for the same `(platform, userId)` is returned again with its
 * remaining TTL, so reopening the connect page does not invalidate the link
 * the person may already have sent from their phone.
 */
export const issueLinkCode = async (
  params: Omit<LinkCodePayload, 'createdAt' | 'pollId'> & { mintCode: () => LinkCode },
): Promise<{ code: LinkCode; expiresAt: number; pollId: string }> => {
  const { mintCode, ...payload } = params;

  const reused = await redisService.messengerLinkToken.refreshReusableCode<LinkCodePayload>({
    platform: payload.platform,
    update: (live) => ({
      ...live,
      activeAgentId: payload.activeAgentId,
      workspaceId: payload.workspaceId,
    }),
    userId: payload.userId,
  });
  if (reused) return reused;

  const ttlSeconds = getMessengerLinkTokenTtl();
  const code = mintCode().toUpperCase();
  const pollId = randomUUID().replaceAll('-', '');
  const value: LinkCodePayload = { ...payload, createdAt: Date.now(), pollId };
  const pollRecord: LinkCodePollRecord = {
    code,
    platform: payload.platform,
    result: { status: 'pending' },
    userId: payload.userId,
  };

  await redisService.messengerLinkToken.saveIssuedCode({
    code,
    platform: payload.platform,
    pollId,
    pollRecord,
    ttlSeconds,
    userId: payload.userId,
    value,
  });

  log(
    'issueLinkCode: issued %s code for user=%s ttl=%ds',
    payload.platform,
    payload.userId,
    ttlSeconds,
  );
  return { code, expiresAt: Date.now() + ttlSeconds * 1000, pollId };
};

/**
 * Atomically take a link code. Only the first inbound carrying the code gets
 * the payload; a replay (or a second phone sending the same code) gets null.
 * Codes are platform-scoped so a Linq code cannot bind a Telegram identity.
 */
export const consumeLinkCode = async (
  code: LinkCode,
  platform: MessengerPlatform,
): Promise<LinkCodePayload | null> => {
  const payload = await redisService.messengerLinkToken.takeCode<LinkCodePayload>(code, platform);
  if (!payload) return null;
  return payload;
};

/** Record the outcome of a consumed code so the polling web page can settle. */
export const settleLinkCode = (
  pollId: string,
  result: Exclude<LinkCodePollStatus, { status: 'pending' }>,
): Promise<void> =>
  redisService.messengerLinkToken.settleCodePoll<LinkCodePollRecord & Record<string, unknown>>(
    pollId,
    (record) => ({ ...record, result }),
  );

/**
 * Read a poll record for its owner. Returns `expired` when the record is gone,
 * belongs to someone else, or the code ran out while still pending.
 */
export const peekLinkCodeStatus = (
  pollId: string,
  userId: string,
): Promise<LinkCodePollStatus | { status: 'expired' }> =>
  redisService.messengerLinkToken.readCodePollStatus<LinkCodePollRecord>(pollId, userId);

/**
 * Put a consumed code back after the bind it was consumed for failed for an
 * unexpected reason (DB unreachable, …), so resending the same code works and
 * the polling page stays `pending` instead of flipping to `expired`. Restores
 * with whatever TTL the code had left; an already-expired code stays gone. NX
 * keeps this from clobbering anything that claimed the key in the meantime.
 */
export const restoreLinkCode = async (code: LinkCode, payload: LinkCodePayload): Promise<void> => {
  const remainingSeconds =
    getMessengerLinkTokenTtl() - Math.floor((Date.now() - payload.createdAt) / 1000);
  const restored = await redisService.messengerLinkToken.restoreCode({
    code,
    payload,
    platform: payload.platform,
    remainingSeconds,
    userId: payload.userId,
  });
  if (restored) {
    log('restoreLinkCode: restored %s code for user=%s', payload.platform, payload.userId);
  }
};
