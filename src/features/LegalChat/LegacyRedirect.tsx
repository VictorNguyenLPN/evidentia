import { INBOX_SESSION_ID } from '@lobechat/const';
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
  const isInbox = aid === INBOX_SESSION_ID || (!!inboxAgentId && aid === inboxAgentId);
  if (!isInbox && !inboxAgentId) return null;
  const query = new URLSearchParams(isInbox ? search : '');
  if (isInbox && topicId) query.set('chat', topicId);
  const suffix = query.size ? `?${query}` : '';
  return <Navigate replace to={buildWorkspaceAwarePath(`/${suffix}${hash}`, workspaceSlug)} />;
};
