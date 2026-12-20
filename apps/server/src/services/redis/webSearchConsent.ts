import type { WebSearchActivity } from '@lobechat/types';

import { getDefaultRedisClient } from './client';

const TICKET_TTL = 15 * 60;
const RECEIPT_TTL = 24 * 60 * 60;
const TOPIC_GRANT_TTL = 30 * RECEIPT_TTL;

export interface WebSearchOwner {
  userId: string;
  workspaceId?: string;
}

export interface WebSearchAssessment {
  agentId: string;
  query: string;
  reason?: string;
  scope: string;
}

export interface WebSearchReceipt {
  activity: WebSearchActivity;
  evidence: { excerpt: string; title: string; url: string }[];
}

export async function getWebSearchConsentStore({ userId, workspaceId }: WebSearchOwner) {
  const redis = await getDefaultRedisClient();
  if (!redis) return;
  const key = (kind: string, id: string) =>
    `chat-web-consent:${JSON.stringify([userId, workspaceId ?? null, kind, id])}`;
  const grantKey = (scope: string) => key('grant', scope);

  return {
    grant: (scope: string) =>
      redis.setex(
        grantKey(scope),
        scope.startsWith('temporary:') ? RECEIPT_TTL : TOPIC_GRANT_TTL,
        '1',
      ),
    hasGrant: async (scope: string) => (await redis.exists(grantKey(scope))) > 0,
    readReceipt: async (scope: string, id: string) => {
      const raw = await redis.get(key(scope, id));
      return raw ? (JSON.parse(raw) as WebSearchReceipt) : undefined;
    },
    revoke: (scope: string) => redis.del(grantKey(scope)),
    saveAssessment: (id: string, assessment: WebSearchAssessment) =>
      redis.setex(key('ticket', id), TICKET_TTL, JSON.stringify(assessment)),
    saveReceipt: (scope: string, id: string, receipt: WebSearchReceipt) =>
      redis.setex(key(scope, id), RECEIPT_TTL, JSON.stringify(receipt)),
    takeAssessment: async (id: string) => {
      // Consume atomically so retries cannot issue a second external search.
      const raw = await redis.eval<string | null>(
        "local value = redis.call('GET', KEYS[1]); if value then redis.call('DEL', KEYS[1]) end; return value",
        1,
        key('ticket', id),
      );
      return raw ? (JSON.parse(raw) as WebSearchAssessment) : undefined;
    },
  };
}
