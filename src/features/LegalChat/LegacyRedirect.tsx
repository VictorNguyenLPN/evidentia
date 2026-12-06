import { Navigate, useLocation, useParams } from 'react-router';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';

export const LegacyLegalChatRedirect = () => {
  const { aid, topicId } = useParams<{ aid: string; topicId?: string }>();
  const { search, hash } = useLocation();
  const workspaceSlug = useActiveWorkspaceSlug();
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  if (!inboxAgentId) return null;
  const query = new URLSearchParams(aid === inboxAgentId ? search : '');
  if (aid === inboxAgentId && topicId) query.set('topic', topicId);
  const suffix = query.size ? `?${query}` : '';
  return <Navigate replace to={buildWorkspaceAwarePath(`/${suffix}${hash}`, workspaceSlug)} />;
};
