import { AGENT_CHAT_TOPIC_URL } from '@lobechat/const';
import type { ChatTopicStatus } from '@lobechat/types';
import { type DropdownItem } from '@lobehub/ui';
import { copyToClipboard, Icon, toast } from '@lobehub/ui';
import { useLatest, useUnmountedRef } from 'ahooks';
import {
  Archive,
  ArchiveRestore,
  Download,
  ExternalLink,
  Hash,
  Link2,
  LucideCopy,
  MessageSquareText,
  PanelRight,
  PanelTop,
  PencilLine,
  Pin,
  PinOff,
  Share,
  SlidersHorizontal,
  Stethoscope,
  Trash,
  Wand2,
} from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { useTopicBugReportMenuItem } from '@/business/client/hooks/useTopicBugReportMenuItem';
import { isDesktop } from '@/const/version';
import { confirmRemoveTopic } from '@/features/DeleteTopicConfirm';
import { isHomePathname } from '@/features/HomeLayout/isHomePathname';
import { legalChatPath } from '@/features/LegalChat/navigation';
import { usePrivateAgentLinkNotice } from '@/features/PrivateAgentLinkNotice';
import { getProjectTopicPath } from '@/features/Projects/Layout/navigation';
import { openShareResourcePanel } from '@/features/ResourceLibraries/ShareResourcePanel';
import { openShareModal } from '@/features/ShareModal';
import { openTopicDoctorModal } from '@/features/TopicDoctorModal';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useActiveLocation } from '@/hooks/useActiveLocation';
import { useAppOrigin } from '@/hooks/useAppOrigin';
import { usePermission } from '@/hooks/usePermission';
import type { NativeContextMenuItem } from '@/libs/contextMenu/types';
import { topicService } from '@/services/topic';
import { useAgentStore } from '@/store/agent';
import { agentSelectors, builtinAgentSelectors } from '@/store/agent/selectors';
import { useChatStore } from '@/store/chat';
import { useElectronStore } from '@/store/electron';
import { useGlobalStore } from '@/store/global';
import { useUserStore } from '@/store/user';
import { labPreferSelectors } from '@/store/user/selectors';
import { isForbiddenError } from '@/utils/forbiddenError';

import { useScopedTopic, useScopedTopics } from '../../useScopedTopics';
import { buildTopicPrompt } from './buildTopicPrompt';
import { useRenameTopic } from './useRenameTopic';

export interface TopicItemDropdownMenuProps {
  completionLabel?: string;
  fav?: boolean;
  id?: string;
  status?: ChatTopicStatus | null;
  title: string;
}

export const useTopicItemDropdownMenu = ({
  completionLabel,
  fav,
  id,
  status,
  title,
}: TopicItemDropdownMenuProps) => {
  const { t } = useTranslation(['topic', 'common', 'chat']);

  const navigate = useWorkspaceAwareNavigate();
  const activeWorkspaceId = useActiveWorkspaceId();
  const activeWorkspaceSlug = useActiveWorkspaceSlug();
  const { pathname, search } = useActiveLocation();
  const inHome = isHomePathname(pathname, activeWorkspaceSlug);
  const routeTopicId = inHome
    ? new URLSearchParams(search).get('chat')
    : pathname.match(/\/project\/[^/]+\/topic\/([^/]+)\/?$/)?.[1];
  // Read after awaits: the user may open another topic, or leave the project
  // (unmounting this sidebar), while an archive is in flight.
  const routeTopicIdRef = useLatest(routeTopicId);
  const unmountedRef = useUnmountedRef();
  const notifyPrivateAgentLink = usePrivateAgentLinkNotice();
  const { allowed: canCreateTopic } = usePermission('create_content');
  const { allowed: canEditTopic } = usePermission('edit_own_content');

  const openTopicInNewWindow = useGlobalStore((s) => s.openTopicInNewWindow);
  const openTopicInPortal = useChatStore((s) => s.openTopicInPortal);
  const scopedTopic = useScopedTopic(id);
  const { scope, refresh } = useScopedTopics();
  const projectHome =
    scope &&
    (inHome ? legalChatPath({ projectId: scope.projectId }) : `/project/${scope.projectId}`);
  const fallbackAgentId = useAgentStore((s) => s.activeAgentId);
  const activeAgentId = scopedTopic?.agentId ?? fallbackAgentId;
  const inboxAgentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  // Project rows carry their agent's provider type, since a cold project visit
  // never loads each row agent's config into the store.
  const isHeterogeneous = useAgentStore(
    (s) =>
      !!scopedTopic?.agentHeterogeneousProviderType ||
      (!!activeAgentId &&
        !!agentSelectors.getAgentConfigById(activeAgentId)(s)?.agencyConfig?.heterogeneousProvider),
  );
  const addTab = useElectronStore((s) => s.addTab);
  const appOrigin = useAppOrigin();
  const enableTopicBugReport = useUserStore(labPreferSelectors.enableTopicBugReport);
  const bugReportItem = useTopicBugReportMenuItem({ agentId: activeAgentId, topicId: id });
  const [duplicateTopic, removeTopic, favoriteTopic, markTopicCompleted, unmarkTopicCompleted] =
    useChatStore((s) => [
      s.duplicateTopic,
      s.removeTopic,
      s.favoriteTopic,
      s.markTopicCompleted,
      s.unmarkTopicCompleted,
    ]);
  const { autoRename, openRename } = useRenameTopic(id, title, activeAgentId);

  const isCompleted = status === 'completed';
  const toggleCompleted = useCallback(async () => {
    if (!id) return;
    if (isCompleted) await unmarkTopicCompleted(id);
    else await markTopicCompleted(id);
    if (scope) {
      if (projectHome && !isCompleted && !unmountedRef.current && routeTopicIdRef.current === id)
        navigate(projectHome);
      await refresh();
    }
  }, [
    id,
    isCompleted,
    markTopicCompleted,
    unmarkTopicCompleted,
    scope,
    projectHome,
    routeTopicIdRef,
    unmountedRef,
    navigate,
    refresh,
  ]);

  const handleExportChat = useCallback(() => {
    if (!id) return;

    void openShareModal({
      context: { agentId: activeAgentId, threadId: null, topicId: id },
    }).catch(() => toast.error(t('operationFailed', { ns: 'common' })));
  }, [activeAgentId, id, t]);

  const dropdownMenu = useCallback((): DropdownItem[] => {
    if (!id) return [];
    const chatPath =
      activeAgentId && activeAgentId !== inboxAgentId
        ? AGENT_CHAT_TOPIC_URL(activeAgentId, id)
        : legalChatPath({ projectId: scope?.projectId, topicId: id });

    const items = [
      {
        disabled: !canEditTopic,
        icon: <Icon icon={PencilLine} />,
        key: 'rename',
        label: t('rename', { ns: 'common' }),
        onClick: openRename,
        sfSymbol: 'pencil',
      },
      {
        disabled: !canEditTopic,
        icon: <Icon icon={fav ? PinOff : Pin} />,
        key: 'favorite',
        label: fav ? t('actions.unpin') : t('actions.pin'),
        onClick: async () => {
          await favoriteTopic(id, !fav);
          if (scope) await refresh();
        },
        sfSymbol: fav ? 'pin.slash' : 'pin',
      },
      {
        disabled: !canEditTopic,
        icon: <Icon icon={isCompleted ? ArchiveRestore : Archive} />,
        key: 'markCompleted',
        label:
          completionLabel ??
          (isCompleted ? t('actions.unmarkCompleted') : t('actions.markCompleted')),
        onClick: toggleCompleted,
        sfSymbol: isCompleted ? 'tray.and.arrow.up' : 'archivebox',
      },
      {
        disabled: !canCreateTopic,
        icon: <Icon icon={LucideCopy} />,
        key: 'duplicate',
        label: t('actions.duplicate'),
        onClick: async () => {
          if (!scope) return duplicateTopic(id);
          const loadingToast = toast.loading(t('duplicateLoading', { ns: 'topic' }));
          try {
            const newId = await topicService.cloneTopic(
              id,
              t('duplicateTitle', { ns: 'chat', title }),
            );
            await refresh();
            navigate(
              inHome
                ? legalChatPath({ projectId: scope.projectId, topicId: newId })
                : getProjectTopicPath(scope.projectId, newId),
            );
            toast.success(t('duplicateSuccess', { ns: 'topic' }));
          } finally {
            loadingToast.close();
          }
        },
      },
      { type: 'divider' as const },
      ...(!activeWorkspaceId
        ? [
            {
              disabled: !canEditTopic,
              icon: <Icon icon={Share} />,
              key: 'share',
              label: t('actions.shareChat'),
              onClick: () =>
                openShareResourcePanel({ id, kind: 'conversation' }, t('actions.shareChat')),
              sfSymbol: 'square.and.arrow.up' as const,
            },
          ]
        : []),
      {
        disabled: !canEditTopic,
        icon: <Icon icon={Download} />,
        key: 'export',
        label: t('shareModal.title', { ns: 'chat' }),
        onClick: handleExportChat,
        sfSymbol: 'square.and.arrow.down',
      },
      {
        icon: <Icon icon={Link2} />,
        key: 'copyLink',
        label: t('actions.copyLink'),
        onClick: async () => {
          const url = `${appOrigin}${buildWorkspaceAwarePath(chatPath, activeWorkspaceSlug)}`;
          await copyToClipboard(url);
          if (!activeAgentId || !(await notifyPrivateAgentLink(activeAgentId)))
            toast.success(t('actions.copyLinkSuccess'));
        },
      },
      { type: 'divider' as const },
      {
        icon: <Icon icon={PanelRight} />,
        key: 'openOnRight',
        label: t('openOnRight', { ns: 'common' }),
        onClick: () => {
          openTopicInPortal(id);
        },
      },
      ...(isDesktop
        ? [
            {
              icon: <Icon icon={PanelTop} />,
              key: 'openInNewTab',
              label: t('actions.openInNewTab'),
              onClick: () => {
                if (!activeAgentId) return;
                const url = buildWorkspaceAwarePath(chatPath, activeWorkspaceSlug);
                addTab(url);
                navigate(url, { escape: true });
              },
            },
            {
              icon: <Icon icon={ExternalLink} />,
              key: 'openInNewWindow',
              label: t('actions.openInNewWindow'),
              onClick: () => {
                if (activeAgentId) openTopicInNewWindow(activeAgentId, id);
              },
            },
          ]
        : []),
      {
        children: [
          ...(autoRename
            ? [
                {
                  disabled: !canEditTopic,
                  icon: <Icon icon={Wand2} />,
                  key: 'autoRename',
                  label: t('actions.autoRename'),
                  onClick: autoRename,
                  sfSymbol: 'wand.and.stars' as const,
                },
              ]
            : []),
          {
            icon: <Icon icon={Hash} />,
            key: 'copySessionId',
            label: t('actions.copySessionId'),
            onClick: async () => {
              await copyToClipboard(id);
              toast.success(t('actions.copySessionIdSuccess'));
            },
          },
          {
            icon: <Icon icon={MessageSquareText} />,
            key: 'copyTopicPrompt',
            label: t('actions.copyTopicPrompt'),
            onClick: async () => {
              await copyToClipboard(
                buildTopicPrompt({ id, title, workspaceId: activeWorkspaceId }),
              );
              toast.success(t('actions.copyTopicPromptSuccess'));
            },
          },
          { type: 'divider' as const },
          {
            disabled: !canEditTopic,
            icon: <Icon icon={Stethoscope} />,
            key: 'diagnose',
            label: t('actions.diagnose'),
            onClick: () => {
              openTopicDoctorModal({ agentId: activeAgentId, topicId: id });
            },
            sfSymbol: 'stethoscope',
          },
          ...(enableTopicBugReport && bugReportItem ? [bugReportItem] : []),
        ],
        icon: SlidersHorizontal,
        key: 'advanced',
        label: t('messageAction.advanced', { ns: 'chat' }),
        type: 'submenu' as const,
      },
      { type: 'divider' as const },
      {
        danger: true,
        disabled: !canEditTopic,
        icon: <Icon icon={Trash} />,
        key: 'delete',
        label: t('delete', { ns: 'common' }),
        onClick: () => {
          void confirmRemoveTopic({
            onConfirm: async (removeFiles) => {
              try {
                await removeTopic(id, removeFiles);
                if (scope) {
                  if (projectHome && routeTopicId === id) navigate(projectHome);
                  await refresh();
                }
              } catch (error) {
                toast.error(
                  isForbiddenError(error)
                    ? t('manageOnlyCreator', { ns: 'common' })
                    : t('operationFailed', { ns: 'common' }),
                );
              }
            },
            topicIds: [id],
          });
        },
        sfSymbol: 'trash',
      },
    ] satisfies NativeContextMenuItem[];
    return items;
  }, [
    routeTopicId,
    inboxAgentId,
    inHome,
    projectHome,
    scope,
    refresh,
    id,
    fav,
    isCompleted,
    completionLabel,
    title,
    canCreateTopic,
    canEditTopic,
    activeAgentId,
    activeWorkspaceId,
    activeWorkspaceSlug,
    appOrigin,
    bugReportItem,
    enableTopicBugReport,
    autoRename,
    duplicateTopic,
    favoriteTopic,
    toggleCompleted,
    removeTopic,
    openRename,
    openTopicInNewWindow,
    openTopicInPortal,
    addTab,
    navigate,
    notifyPrivateAgentLink,
    t,
    handleExportChat,
  ]);
  // Heterogeneous agents (Claude Code / Codex) run task-like topics that get
  // archived once done, so their sidebar rows surface archive as a one-click action.
  const canInlineArchive = !!id && canEditTopic && isHeterogeneous;

  return { canInlineArchive, dropdownMenu, isCompleted, toggleCompleted };
};
