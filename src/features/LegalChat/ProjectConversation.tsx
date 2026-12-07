import { Flexbox } from '@lobehub/ui';
import type { ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { AsyncError } from '@/components/AsyncError';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';
import { NavHeader } from '@/features/NavHeader';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';
import { useCurrentProjectDetail, useProjectStore } from '@/store/project';

import { legalChatPath } from './navigation';
import { ProjectDraft } from './ProjectDraft';

const ConversationLoading = () => (
  <>
    <NavHeader
      left={
        <Flexbox aria-hidden style={{ marginInlineStart: 8 }}>
          <SkeletonBar height={14} width={120} />
        </Flexbox>
      }
    />
    <ConversationSegmentSkeleton />
  </>
);

export const ProjectConversationGuard = ({ children }: { children: ReactNode }) => {
  const [query] = useSearchParams();
  const projectId = query.get('project') ?? undefined;
  const topicId = query.get('topic') ?? undefined;
  const project = useCurrentProjectDetail(projectId);
  const projectSync = useProjectStore((s) => s.useFetchProjectDetail)(projectId);
  const topicSync = useChatStore((s) => s.useFetchTopicDetail)(topicId);
  const topic = useChatStore((s) =>
    topicId ? topicSelectors.getTopicById(topicId)(s) : undefined,
  );
  const workspaceSlug = useActiveWorkspaceSlug();

  if (topicId && topicSync.error)
    return <AsyncError error={topicSync.error} variant="page" onRetry={topicSync.revalidate} />;
  if (topicId && !topic)
    return topicSync.isHydrated && !topicSync.isValidating ? (
      <AsyncError variant="page" onRetry={topicSync.revalidate} />
    ) : (
      <ConversationLoading />
    );
  // The stored membership owns the URL; opening a different project never moves a conversation.
  if (topic && (topic.projectId ?? undefined) !== projectId)
    return (
      <Navigate
        replace
        to={buildWorkspaceAwarePath(
          legalChatPath({ topicId, projectId: topic.projectId }),
          workspaceSlug,
        )}
      />
    );
  if (projectId && projectSync.error)
    return <AsyncError error={projectSync.error} variant="page" onRetry={projectSync.revalidate} />;
  if (projectId && !project)
    return projectSync.isHydrated && !projectSync.isValidating ? (
      <AsyncError variant="page" onRetry={projectSync.revalidate} />
    ) : (
      <ConversationLoading />
    );
  if (projectId && !topicId) return <ProjectDraft projectId={projectId}>{children}</ProjectDraft>;
  return children;
};
