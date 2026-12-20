import { shallow } from 'zustand/shallow';

import { dataSelectors, useConversationStore } from '../store';
import { type PendingWebSearchConsent, usePendingWebSearchConsent } from './request';

export const useWebSearchApprovals = () => {
  const requests = usePendingWebSearchConsent((state) => state.requests);
  return useConversationStore((state) => {
    const { temporary, topicId } = state.context;
    return Object.entries(requests).flatMap(([messageId, request]): PendingWebSearchConsent[] => {
      if (!request || !dataSelectors.getDbMessageById(messageId)(state)) return [];
      const belongsToConversation = temporary
        ? request.scope.startsWith('temporary:')
        : !!topicId && request.scope === `topic:${topicId}`;
      return belongsToConversation ? [request] : [];
    });
  }, shallow);
};
