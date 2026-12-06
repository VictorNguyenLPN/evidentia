import { useCallback } from 'react';

import { useCacheScope } from '@/libs/swr/useCacheScope';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { useGlobalStore } from '@/store/global';

interface ResolvedHomeAgent {
  agentId: string | undefined;
  isInbox: boolean;
}

/**
 * Persist the home-page Agent choice for the current cache scope only, so it
 * never follows the user into another workspace or account.
 */
export const useSelectHomeAgent = (): ((agentId: string) => void) => {
  const scope = useCacheScope();
  const updateSystemStatus = useGlobalStore((s) => s.updateSystemStatus);

  return useCallback(
    (agentId: string) => {
      updateSystemStatus({ homeSelectedAgentIdByScope: { [scope]: agentId } });
    },
    [scope, updateSystemStatus],
  );
};

/** Resolve the current scope’s legal agent without rewriting saved platform preferences. */
export const useResolvedHomeAgentId = (): ResolvedHomeAgent => {
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);

  return {
    agentId,
    isInbox: !!agentId,
  };
};
