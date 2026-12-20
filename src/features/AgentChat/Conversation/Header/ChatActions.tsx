import { ActionIcon, type DropdownItem, DropdownMenu, toast } from '@lobehub/ui';
import { Download, MoreHorizontal, PencilLine, Share2, Star, StarOff, Trash } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useRenameTopic } from '@/features/AgentSidebar/Topic/List/Item/useRenameTopic';
import { confirmRemoveTopic } from '@/features/DeleteTopicConfirm';
import { openShareResourcePanel } from '@/features/ResourceLibraries/ShareResourcePanel';
import { openShareModal } from '@/features/ShareModal/loader';
import { usePermission } from '@/hooks/usePermission';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';
import { useProjectDirectoryStore } from '@/store/projectWorkingDirectory';
import { useHeaderActionSize } from '@/styles/density';
import { isForbiddenError } from '@/utils/forbiddenError';

interface ChatActionsProps {
  agentId: string;
  mobile: boolean;
  topicId: string;
}

export const ChatActions = ({ agentId, mobile, topicId }: ChatActionsProps) => {
  const { t } = useTranslation(['topic', 'common', 'chat']);
  const { allowed } = usePermission('edit_own_content');
  const topic = useChatStore(topicSelectors.getTopicById(topicId));
  const size = useHeaderActionSize(true);
  const projectId = topic?.projectId ?? undefined;
  const { openRename } = useRenameTopic(topic?.id, topic?.title ?? '', agentId, projectId);

  if (!topic || !allowed) return null;

  const showError = (error: unknown) => {
    toast.error(
      t(isForbiddenError(error) ? 'manageOnlyCreator' : 'operationFailed', { ns: 'common' }),
    );
  };

  const refreshProject = async () => {
    if (projectId) await useProjectDirectoryStore.getState().refreshProjectTopics(projectId);
  };

  const items: DropdownItem[] = [
    { icon: PencilLine, key: 'rename', label: t('renameModal.title'), onClick: openRename },
    {
      icon: topic.favorite ? StarOff : Star,
      key: 'favorite',
      label: t(topic.favorite ? 'actions.removeFavorite' : 'actions.addFavorite'),
      onClick: async () => {
        try {
          const store = useChatStore.getState();
          const current = topicSelectors.getTopicById(topicId)(store);
          if (!current) return;
          await store.favoriteTopic(topicId, !current.favorite);
          await refreshProject();
        } catch (error) {
          showError(error);
        }
      },
    },
    {
      icon: Share2,
      key: 'share',
      label: t('actions.shareChat'),
      onClick: () =>
        openShareResourcePanel({ id: topicId, kind: 'conversation' }, t('actions.shareChat')),
    },
    {
      icon: Download,
      key: 'export',
      label: t('shareModal.title', { ns: 'chat' }),
      onClick: () => {
        void openShareModal({
          context: { agentId, threadId: null, topicId },
        }).catch(showError);
      },
    },
    { type: 'divider' },
    {
      danger: true,
      icon: Trash,
      key: 'delete',
      label: t('actions.removeTopic'),
      onClick: () => {
        void confirmRemoveTopic({
          onConfirm: async (removeFiles) => {
            try {
              await useChatStore.getState().removeTopic(topicId, removeFiles);
              await refreshProject();
            } catch (error) {
              showError(error);
              throw error;
            }
          },
          topicIds: [topicId],
        });
      },
    },
  ];

  return (
    <DropdownMenu
      iconSpaceMode="group"
      items={items}
      placement="bottomRight"
      popupProps={{ style: { minWidth: 200 } }}
    >
      <ActionIcon
        aria-label={t('actions.more')}
        icon={MoreHorizontal}
        size={mobile ? { blockSize: 44, size: 20 } : size}
        title={t('actions.more')}
      />
    </DropdownMenu>
  );
};
