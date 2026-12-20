import { randomUUID } from 'node:crypto';

import { BUILTIN_AGENT_SLUGS } from '@lobechat/builtin-agents';
import { RequestTrigger, type WebSearchActivity } from '@lobechat/types';
import { withTimeout } from 'es-toolkit';

import { AgentModel } from '@/database/models/agent';
import type { LobeChatDatabase } from '@/database/types';
import { initModelRuntimeFromDB } from '@/server/modules/ModelRuntime';
import {
  getWebSearchConsentStore,
  type WebSearchOwner,
  type WebSearchReceipt,
} from '@/server/services/redis/webSearchConsent';
import { SearchService } from '@/server/services/search';
import { getUserChannelPreferences } from '@/server/services/search/userChannels';
import { resolveConfiguredServiceModel } from '@/server/services/systemAgent/serviceModels';

import { logPublicLawFailure } from './diagnostics';
import { DECISION_TIMEOUT_MS, needsWebSearchQuestion } from './webSearchDecision';

const SEARCH_TIMEOUT_MS = 12_000;

type Choice = WebSearchActivity['choice'];

export const topicWebSearchScope = (topicId: string) => `topic:${topicId}`;
export const temporaryWebSearchScopePattern = /^temporary:[\da-f-]{36}$/i;

async function isInboxSearchOff(db: LobeChatDatabase, owner: WebSearchOwner, agentId: string) {
  const agent = new AgentModel(db, owner.userId, owner.workspaceId);
  if ((await agent.resolveIdBySlug(BUILTIN_AGENT_SLUGS.inbox)) !== agentId) return false;
  const config = await agent.getAgentConfigById(agentId);
  return !!config && (config.chatConfig?.searchMode ?? 'off') === 'off';
}

export async function assessWebSearch(
  db: LobeChatDatabase,
  owner: WebSearchOwner,
  { agentId, question, scope }: { agentId: string; question: string; scope: string },
  signal?: AbortSignal,
) {
  const query = question.trim();
  if (!query || query.length > 500 || !(await isInboxSearchOff(db, owner, agentId))) return;

  const store = await getWebSearchConsentStore(owner);
  if (!store) return;

  const decisionSignal = AbortSignal.any([
    AbortSignal.timeout(DECISION_TIMEOUT_MS),
    ...(signal ? [signal] : []),
  ]);
  const result = await withTimeout(async () => {
    const selection = await resolveConfiguredServiceModel(
      db,
      owner.userId,
      'decision',
      owner.workspaceId,
    );
    if (!selection) return;
    const { model, provider } = selection;
    const runtime = await initModelRuntimeFromDB(db, owner.userId, provider, owner.workspaceId);
    decisionSignal.throwIfAborted();
    return runtime.decide(
      {
        model,
        questions: { needsWebSearch: needsWebSearchQuestion },
        state: { conversation: [{ content: query, role: 'user' }] },
      },
      { metadata: { trigger: RequestTrigger.Api }, signal: decisionSignal, user: owner.userId },
    );
  }, DECISION_TIMEOUT_MS);
  signal?.throwIfAborted();
  const decision = result?.answers?.needsWebSearch;
  if (
    decision?.type !== 'boolean' ||
    !Number.isFinite(decision.probability) ||
    decision.probability < 0.5
  )
    return;

  const reason =
    result?.providerMetadata?.lobehub?.evidence?.needsWebSearch
      ?.replaceAll(/\s+/g, ' ')
      .trim()
      .slice(0, 500) || undefined;
  const ticket = randomUUID();
  await store.saveAssessment(ticket, { agentId, query, reason, scope });
  return {
    query,
    reason,
    remembered: await store.hasGrant(scope),
    ticket,
  };
}

const isWebUrl = (value: string) => {
  const url = URL.parse(value);
  return (
    !!url &&
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username &&
    !url.password
  );
};

export async function resolveWebSearch(
  db: LobeChatDatabase,
  owner: WebSearchOwner,
  ticket: string,
  choice: Choice,
  signal?: AbortSignal,
) {
  const store = await getWebSearchConsentStore(owner);
  if (!store) return;

  const assessment = await store.takeAssessment(ticket);
  if (!assessment) return;
  const { agentId, query, reason, scope } = assessment;

  const activity: WebSearchActivity = {
    choice,
    query,
    reason,
    scope: choice === 'chat' || choice === 'remembered' ? scope : undefined,
    sources: [],
    status: 'declined',
  };
  const receipt: WebSearchReceipt = { activity, evidence: [] };

  if (choice !== 'declined') {
    if (!(await isInboxSearchOff(db, owner, agentId))) return;
    signal?.throwIfAborted();
    if (choice === 'chat') await store.grant(scope);
    try {
      const userChannels = await getUserChannelPreferences(db, owner.userId);
      signal?.throwIfAborted();
      // After loading channel preferences, recheck a remembered grant in case it was revoked.
      if (choice === 'remembered' && !(await store.hasGrant(scope))) return;
      const result = await withTimeout(
        () => new SearchService({ userChannels }).webSearch({ query }),
        SEARCH_TIMEOUT_MS,
      );
      const urls = new Set<string>();
      receipt.evidence = result.results
        .filter(({ url }) => {
          if (urls.has(url) || !isWebUrl(url)) return false;
          urls.add(url);
          return true;
        })
        .slice(0, 5)
        .map(({ content, title, url }) => ({
          excerpt: content?.slice(0, 1200) ?? '',
          title: title?.trim().slice(0, 300) || new URL(url).hostname,
          url,
        }));
      activity.sources = receipt.evidence.map(({ title, url }) => ({ title, url }));
      activity.status = result.errorDetail ? 'failed' : receipt.evidence.length ? 'found' : 'empty';
    } catch (error) {
      activity.status = 'failed';
      logPublicLawFailure('consented web search', error);
    }
  }

  await store.saveReceipt(scope, ticket, receipt);
  return ticket;
}

export async function readWebSearchReceipt(
  owner: WebSearchOwner,
  scope: string | undefined,
  receiptId: string | undefined,
  question: string,
) {
  if (!scope || !receiptId || !/^[\da-f-]{36}$/i.test(receiptId)) return;
  const store = await getWebSearchConsentStore(owner);
  const receipt = await store?.readReceipt(scope, receiptId);
  if (receipt?.activity.query === question.trim()) return receipt;
}

export async function revokeWebSearch(owner: WebSearchOwner, scope: string) {
  const store = await getWebSearchConsentStore(owner);
  if (!store) return false;
  await store.revoke(scope);
  return true;
}
