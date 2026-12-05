import { randomUUID } from 'node:crypto';

import type { ScmProvider } from '@lobechat/types';
import debug from 'debug';

import { redisService } from '@/server/services/redis';

const log = debug('lobe-server:scm:oauth-state');

export interface ScmInstallStatePayload {
  /** LobeHub user who clicked "Connect"; the installation binds to them. */
  lobeUserId: string;
  /** Where to send the user after the callback (relative path). */
  returnTo?: string;
  ts: number;
  /** Workspace to bind the installation to; null for a personal connection. */
  workspaceId?: string | null;
}

/**
 * Single-use state for the install redirect, same Redis pattern as the
 * messenger OAuth flow: TTL-bound, deleted on first consume, so the callback
 * cannot be replayed to bind a second installation to the same click.
 */
export const issueScmInstallState = async (
  payload: Omit<ScmInstallStatePayload, 'ts'>,
): Promise<string> => {
  const state = randomUUID().replaceAll('-', '');
  const value: ScmInstallStatePayload = { ...payload, ts: Date.now() };

  await redisService.scm.saveInstallState(state, value);
  log('issued state for user=%s workspace=%s', payload.lobeUserId, payload.workspaceId ?? '-');
  return state;
};

export const consumeScmInstallState = (state: string): Promise<ScmInstallStatePayload | null> =>
  redisService.scm.consumeInstallState<ScmInstallStatePayload>(state);

export interface ScmInstallClaimPayload {
  installationId: string;
  /** LobeHub user the callback resolved from the session; only they may redeem it. */
  lobeUserId: string;
  provider: ScmProvider;
  ts: number;
}

/**
 * Proof that *this* user just came back from GitHub holding *this*
 * installation. An installation id is a small integer an attacker can guess,
 * so the confirmation mutation must not accept one on its own: the callback
 * mints a single-use claim bound to the session it resolved, and redeeming
 * it is what authorizes the bind.
 */
export const issueScmInstallClaim = async (
  payload: Omit<ScmInstallClaimPayload, 'ts'>,
): Promise<string | null> => {
  const claim = randomUUID().replaceAll('-', '');
  const value: ScmInstallClaimPayload = { ...payload, ts: Date.now() };

  const saved = await redisService.scm.saveInstallClaim(claim, value);
  if (!saved) return null;

  log(
    'issued install claim for user=%s installation=%s',
    payload.lobeUserId,
    payload.installationId,
  );
  return claim;
};

export const consumeScmInstallClaim = (claim: string): Promise<ScmInstallClaimPayload | null> =>
  redisService.scm.consumeInstallClaim<ScmInstallClaimPayload>(claim);
