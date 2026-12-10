import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';

interface ResolvedHomeAgent {
  agentId: string | undefined;
  isInbox: boolean;
}

/** Resolve the current scope’s legal agent without rewriting saved platform preferences. */
export const useResolvedHomeAgentId = (): ResolvedHomeAgent => {
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);

  return {
    agentId,
    isInbox: !!agentId,
  };
};
