'use client';

import { useAgentStore } from '@/store/agent';
import { chatConfigByIdSelectors } from '@/store/agent/selectors';

import { useAgentId } from './useAgentId';

/**
 * Hook to check if search is enabled for the current agent context.
 * Uses agentId from ChatInput store if provided, otherwise falls back to activeAgentId.
 */
export const useAgentEnableSearch = () => {
  const agentId = useAgentId();
  return useAgentStore(chatConfigByIdSelectors.isEnableSearchById(agentId));
};
