import { useSearchParams } from 'react-router';

import { useInitAgentConfig } from '@/hooks/useInitAgentConfig';
import { useAgentIdStoreSync } from '@/routes/(main)/agent/_layout/useAgentIdStoreSync';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';

export const LegalAgentSync = () => {
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const [searchParams] = useSearchParams();
  useInitAgentConfig(agentId);
  useAgentIdStoreSync({ activeId: agentId, topicFromQuery: searchParams.get('topic') });
  return null;
};
