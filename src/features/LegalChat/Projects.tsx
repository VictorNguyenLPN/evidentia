import { ActionIcon, Center, Collapsible, Flexbox, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { FolderOpen, Pin, Plus, SquarePen } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { NavRowsSkeleton } from '@/components/Skeleton/NavPanel/SideBar';
import { MAIN_SIDEBAR_EXCLUDE_TRIGGERS } from '@/const/topic';
import { TopicListScopeContext } from '@/features/AgentSidebar/Topic/TopicListScope';
import { EmptyNavItem } from '@/features/NavPanel/components/EmptyNavItem';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useRevalidateWhileUnlisted } from '@/features/Projects/Conversation/useRevalidateWhileUnlisted';
import { projectIcon } from '@/features/Projects/ProjectAvatar';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { compareTopicPins } from '@/store/chat/slices/topic/selectors';
import { type ProjectListItem, useLoadedProjectList, useProjectStore } from '@/store/project';
import { useProjectDirectoryStore, useProjectTopics } from '@/store/projectWorkingDirectory';

import { legalChatPath } from './navigation';
import { ProjectMenu } from './ProjectMenu';
import { openProjectSettingsModal } from './ProjectSettingsModal';
import { SidebarChatList } from './SidebarChatList';
import { SidebarSection } from './SidebarSection';

const ProjectChats = ({ projectId }: { projectId: string }) => {
  const { t } = useTranslation(['project', 'topic']);
  const navigate = useWorkspaceAwareNavigate();
  const { allowed } = usePermission('create_content');
  const sync = useProjectDirectoryStore((s) => s.useFetchProjectTopics)(projectId);
  const topics = useProjectTopics(projectId);
  const [query] = useSearchParams();
  const activeTopicId = query.get('chat') ?? undefined;
  useRevalidateWhileUnlisted(
    sync.hasData &&
      query.get('project') === projectId &&
      !!activeTopicId &&
      !topics.some((topic) => topic.id === activeTopicId),
    activeTopicId,
    sync.revalidate,
  );
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const visibleTopics = topics
    .filter(
      (topic) =>
        topic.agentId === agentId &&
        !MAIN_SIDEBAR_EXCLUDE_TRIGGERS.some((trigger) => trigger === topic.trigger),
    )
    .sort(compareTopicPins);
  return (
    <AsyncBoundary
      data={sync.hasData ? visibleTopics : undefined}
      error={sync.error}
      isEmpty={visibleTopics.length === 0}
      isLoading={!sync.hasData && !sync.error}
      loading={<NavRowsSkeleton hideIcon count={2} />}
      empty={
        <EmptyNavItem
          disabled={!allowed}
          title={t('management.actions.newChat', { ns: 'topic' })}
          onClick={() => navigate(legalChatPath({ projectId }))}
        />
      }
      onRetry={sync.revalidate}
    >
      <TopicListScopeContext value={{ projectId }}>
        <SidebarChatList topics={visibleTopics} />
      </TopicListScopeContext>
    </AsyncBoundary>
  );
};

const ProjectRow = ({ project }: { project: ProjectListItem }) => {
  const { t } = useTranslation(['project', 'topic']);
  const chatListId = useId();
  const { allowed } = usePermission('create_content');
  const [query] = useSearchParams();
  const selected = query.get('project') === project.id;
  const [previousSelection, setPreviousSelection] = useState(selected);
  const [open, setOpen] = useState(selected);
  if (selected !== previousSelection) {
    setPreviousSelection(selected);
    if (selected) setOpen(true);
  }
  const navigate = useWorkspaceAwareNavigate();
  const startTopic = () => {
    setOpen(true);
    navigate(legalChatPath({ projectId: project.id }));
  };
  const newChatLabel = t('actions.addNewTopicInProject', { ns: 'topic', directory: project.name });
  return (
    <Flexbox>
      <NavItem
        titleMarquee
        aria-controls={chatListId}
        aria-description={project.pinnedAt ? t('pinned', { ns: 'topic' }) : undefined}
        aria-expanded={open}
        aria-label={project.name}
        icon={project.avatar ? projectIcon(project) : FolderOpen}
        iconColor={selected ? cssVar.colorText : undefined}
        role="button"
        tabIndex={0}
        title={project.name}
        titleColor={selected ? cssVar.colorText : undefined}
        actions={() => (
          <>
            <ActionIcon
              aria-label={newChatLabel}
              disabled={!allowed}
              icon={SquarePen}
              size="small"
              title={newChatLabel}
              onClick={startTopic}
            />
            <ProjectMenu
              project={project}
              onStartTopic={startTopic}
              onDeleted={() => {
                if (selected) navigate('/');
              }}
            />
          </>
        )}
        slots={
          project.pinnedAt
            ? {
                titleSuffix: (
                  <Center aria-hidden flex="none" height={24} width={24}>
                    <Icon color={cssVar.colorTextDescription} icon={Pin} size={12} />
                  </Center>
                ),
              }
            : undefined
        }
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
          event.preventDefault();
          setOpen((value) => !value);
        }}
      />
      <div data-topic-list-root="" id={chatListId}>
        <Collapsible contentStyle={{ paddingBlockStart: 1 }} open={open}>
          <ProjectChats projectId={project.id} />
        </Collapsible>
      </div>
    </Flexbox>
  );
};

export const LegalProjects = () => {
  const { t } = useTranslation('project');
  const { allowed } = usePermission('create_content');
  const projects = useLoadedProjectList();
  const sync = useProjectStore((s) => s.useFetchProjectList)();
  return (
    <SidebarSection
      showActionsWhenOpen={projects?.length !== 0}
      title={t('legal.sidebarTitle')}
      actions={
        <ActionIcon
          aria-label={t('create.title')}
          disabled={!allowed}
          icon={Plus}
          size="small"
          title={t('create.title')}
          onClick={() => openProjectSettingsModal()}
        />
      }
    >
      <AsyncBoundary
        data={projects}
        error={sync.error}
        isEmpty={projects?.length === 0}
        isLoading={projects === undefined && !sync.error}
        loading={<NavRowsSkeleton count={2} />}
        empty={
          <EmptyNavItem
            disabled={!allowed}
            title={t('sidebar.emptyAction')}
            onClick={() => openProjectSettingsModal()}
          />
        }
        onRetry={sync.revalidate}
      >
        <Flexbox gap={1}>
          {projects
            ?.toSorted((a, b) => Number(b.pinnedAt ?? 0) - Number(a.pinnedAt ?? 0))
            .map((project) => (
              <ProjectRow key={project.id} project={project} />
            ))}
        </Flexbox>
      </AsyncBoundary>
    </SidebarSection>
  );
};
