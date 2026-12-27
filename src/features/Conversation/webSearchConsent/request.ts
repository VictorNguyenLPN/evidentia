import type { WebSearchActivity } from '@lobechat/types';
import { create } from 'zustand';

import { lambdaClient } from '@/libs/trpc/client';
import { getAgentStoreState } from '@/store/agent';
import { builtinAgentSelectors, chatConfigByIdSelectors } from '@/store/agent/selectors';
import { getPublicLawDialogue } from '@/utils/publicLawDialogue';

export type WebSearchChoice = Exclude<WebSearchActivity['choice'], 'remembered'>;

export interface PendingWebSearchConsent {
  choose: (choice: WebSearchChoice) => void;
  query: string;
  reason?: string;
  scope: string;
  submitting?: boolean;
  ticket: string;
}

export const usePendingWebSearchConsent = create<{
  requests: Partial<Record<string, PendingWebSearchConsent>>;
}>(() => ({ requests: {} }));

const setRequest = (messageId: string, request: PendingWebSearchConsent) =>
  usePendingWebSearchConsent.setState(({ requests }) => ({
    requests: { ...requests, [messageId]: request },
  }));

const clearRequest = (messageId: string, ticket: string) =>
  usePendingWebSearchConsent.setState((state) => {
    if (state.requests[messageId]?.ticket !== ticket) return state;
    const requests = { ...state.requests };
    delete requests[messageId];
    return { requests };
  });

const waitForChoice = (
  messageId: string,
  { query, reason, scope, ticket }: Omit<PendingWebSearchConsent, 'choose' | 'submitting'>,
  signal: AbortSignal,
) =>
  new Promise<WebSearchChoice | undefined>((resolve) => {
    if (signal.aborted) return resolve(undefined);
    const abort = () => resolve(undefined);
    const request: PendingWebSearchConsent = {
      choose: (choice) => {
        const current = usePendingWebSearchConsent.getState().requests[messageId];
        if (current?.ticket !== ticket || current.submitting || signal.aborted) return;
        signal.removeEventListener('abort', abort);
        setRequest(messageId, { ...request, submitting: true });
        resolve(choice);
      },
      query,
      reason,
      scope,
      ticket,
    };
    signal.addEventListener('abort', abort, { once: true });
    setRequest(messageId, request);
  });

export const canAskForWebSearch = (agentId: string, question: string) => {
  const state = getAgentStoreState();
  const length = question.trim().length;
  return (
    length > 0 &&
    length <= 500 &&
    builtinAgentSelectors.inboxAgentId(state) === agentId &&
    chatConfigByIdSelectors.getSearchModeById(agentId)(state) === 'off'
  );
};

export async function requestWebSearchConsent({
  agentId,
  attachments,
  messageId,
  question,
  scope,
  signal,
}: {
  agentId: string;
  attachments?: { fileList?: unknown; metadata?: unknown };
  messageId: string;
  question: string;
  scope: string;
  signal: AbortSignal;
}) {
  if (signal.aborted || !canAskForWebSearch(agentId, question)) return;
  let ticket: string | undefined;
  try {
    const api = lambdaClient.aiAgent;
    const [latest] = getPublicLawDialogue([{ ...attachments, content: question, role: 'user' }]);
    const assessment = await api.assessWebSearch.mutate(
      {
        agentId,
        fileIds: latest?.fileIds,
        question: question.trim(),
        scope,
        selections: latest?.selections,
      },
      { signal },
    );
    if (!assessment || signal.aborted) return;
    ticket = assessment.ticket;
    const choice = assessment.remembered
      ? 'remembered'
      : await waitForChoice(messageId, { ...assessment, scope }, signal);
    if (!choice || signal.aborted) return;
    return (await api.resolveWebSearch.mutate({ choice, ticket }, { signal })) ?? undefined;
  } catch {
    // The legal library and chat still handle the turn if web verification is unavailable.
  } finally {
    if (ticket) clearRequest(messageId, ticket);
  }
}

export const revokeWebSearchConsent = (scope: string) =>
  lambdaClient.aiAgent.revokeWebSearch.mutate({ scope });
