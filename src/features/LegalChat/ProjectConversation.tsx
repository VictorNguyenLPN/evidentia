import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { AsyncError, type AsyncErrorProps } from '@/components/AsyncError';
import { PageHeader } from '@/features/NavHeader/PageHeader';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';
import { useCurrentProjectDetail, useProjectStore } from '@/store/project';

import { legalChatPath } from './navigation';
import { ProjectDraft } from './ProjectDraft';
import { LegalChatSkeleton } from './Skeleton';

const ConversationError = ({ error, onRetry }: Pick<AsyncErrorProps, 'error' | 'onRetry'>) => {
  const { t } = useTranslation('topic');
  return (
    <>
      <PageHeader heading={t('sidebar.chats')} />
      <AsyncError error={error} variant="page" onRetry={onRetry} />
    </>
  );
};

const canKeepLoadedContent = (error: unknown) => {
  const { retryable, status } = normalizeAsyncError(error);
  return retryable && status !== 404;
};

export const ProjectConversationGuard = ({ children }: { children: ReactNode }) => {
  const [query] = useSearchParams();
  const projectId = query.get('project') ?? undefined;
  const topicId = query.get('chat') ?? undefined;
  const project = useCurrentProjectDetail(projectId);
  const projectSync = useProjectStore((s) => s.useFetchProjectDetail)(projectId);
  const topicSync = useChatStore((s) => s.useFetchTopicDetail)(topicId);
  const topic = useChatStore((s) =>
    topicId ? topicSelectors.getTopicById(topicId)(s) : undefined,
  );
  const workspaceSlug = useActiveWorkspaceSlug();
  const topicError = topicId ? topicSync.error : undefined;
  const projectError = projectId ? projectSync.error : undefined;

  if (topicError && (!topic || !canKeepLoadedContent(topicError)))
    return <ConversationError error={topicError} onRetry={topicSync.revalidate} />;
  if (topicId && !topic)
    return topicSync.isHydrated && !topicSync.isValidating ? (
      <ConversationError onRetry={topicSync.revalidate} />
    ) : (
      <LegalChatSkeleton />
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
  if (projectError && (!project || !canKeepLoadedContent(projectError)))
    return <ConversationError error={projectError} onRetry={projectSync.revalidate} />;
  if (projectId && !project)
    return projectSync.isHydrated && !projectSync.isValidating ? (
      <ConversationError onRetry={projectSync.revalidate} />
    ) : (
      <LegalChatSkeleton />
    );
  return (
    <>
      {topicError ? (
        <AsyncError error={topicError} variant="inline" onRetry={topicSync.revalidate} />
      ) : projectError ? (
        <AsyncError error={projectError} variant="inline" onRetry={projectSync.revalidate} />
      ) : null}
      {projectId && !topicId ? (
        <ProjectDraft projectId={projectId}>{children}</ProjectDraft>
      ) : (
        children
      )}
    </>
  );
};
