import { ActionIcon, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Folder, FolderOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { MAIN_SIDEBAR_EXCLUDE_TRIGGERS } from '@/const/topic';
import { TopicItem } from '@/features/AgentSidebar/Topic/List/Item';
import { TopicListScopeContext } from '@/features/AgentSidebar/Topic/TopicListScope';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useRevalidateWhileUnlisted } from '@/features/Projects/Conversation/useRevalidateWhileUnlisted';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { type ProjectListItem, useLoadedProjectList, useProjectStore } from '@/store/project';
import { useProjectDirectoryStore, useProjectTopics } from '@/store/projectWorkingDirectory';

import { openCreateLegalProjectModal } from './CreateProjectModal';
import { legalChatPath } from './navigation';
import { SidebarSection } from './SidebarSection';

const styles = stylex.create({
  pinned: { backgroundColor: cssVar.colorPrimaryBg, borderRadius: cssVar.borderRadiusSM },
});

const ProjectChats = ({ projectId }: { projectId: string }) => {
  const sync = useProjectDirectoryStore((s) => s.useFetchProjectTopics)(projectId);
  const topics = useProjectTopics(projectId);
  const [query] = useSearchParams();
  const activeTopicId = query.get('topic') ?? undefined;
  useRevalidateWhileUnlisted(
    sync.hasData &&
      query.get('project') === projectId &&
      !!activeTopicId &&
      !topics.some((topic) => topic.id === activeTopicId),
    activeTopicId,
    sync.revalidate,
  );
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  return (
    <AsyncBoundary
      data={sync.hasData ? topics : undefined}
      error={sync.error}
      isLoading={!sync.hasData && !sync.error}
      loading={<SkeletonList rows={2} />}
      onRetry={sync.revalidate}
    >
      <TopicListScopeContext value={{ projectId }}>
        <Flexbox gap={1} paddingInline={12}>
          {topics
            .filter(
              (topic) =>
                topic.agentId === agentId &&
                !MAIN_SIDEBAR_EXCLUDE_TRIGGERS.some((trigger) => trigger === topic.trigger),
            )
            .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite))
            .map((topic) => (
              <div
                className={stylex.props(topic.favorite && styles.pinned).className}
                key={topic.id}
              >
                <TopicItem
                  fav={topic.favorite ?? false}
                  hasGoal={topic.hasGoal}
                  id={topic.id}
                  key={topic.id}
                  metadata={topic.metadata ?? undefined}
                  runStartedAt={topic.runStartedAt}
                  status={topic.status}
                  title={topic.title ?? ''}
                  userId={topic.userId}
                />
              </div>
            ))}
        </Flexbox>
      </TopicListScopeContext>
    </AsyncBoundary>
  );
};

const ProjectRow = ({ project }: { project: ProjectListItem }) => {
  const [query] = useSearchParams();
  const [open, setOpen] = useState(query.get('project') === project.id);
  const navigate = useWorkspaceAwareNavigate();
  return (
    <div>
      <NavItem
        active={query.get('project') === project.id}
        aria-expanded={open}
        icon={open ? FolderOpen : Folder}
        title={project.name}
        onClick={() => {
          setOpen(!open);
          navigate(legalChatPath({ projectId: project.id }));
        }}
      />
      {open && <ProjectChats projectId={project.id} />}
    </div>
  );
};

export const LegalProjects = () => {
  const { t } = useTranslation('project');
  const { allowed } = usePermission('create_content');
  const projects = useLoadedProjectList();
  const sync = useProjectStore((s) => s.useFetchProjectList)();
  return (
    <SidebarSection
      title={t('legalDemo.sidebarTitle')}
      actions={
        <ActionIcon
          aria-label={t('create.title')}
          disabled={!allowed}
          icon={Plus}
          size="small"
          title={t('create.title')}
          onClick={() => openCreateLegalProjectModal()}
        />
      }
    >
      <AsyncBoundary
        data={projects}
        error={sync.error}
        isLoading={projects === undefined && !sync.error}
        loading={<SkeletonList rows={2} />}
        onRetry={sync.revalidate}
      >
        <Flexbox gap={4}>
          {projects?.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </Flexbox>
      </AsyncBoundary>
    </SidebarSection>
  );
};
