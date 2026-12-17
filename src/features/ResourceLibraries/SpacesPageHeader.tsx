import type { DropdownItem } from '@lobehub/ui';
import { MessageSquareTextIcon, SparklesIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useConversationStore } from '@/features/Conversation/store';
import { AutoSaveHint } from '@/features/EditorCanvas';
import { useDocumentComments } from '@/features/PageEditor/DocumentComments/context';
import { useMenu } from '@/features/PageEditor/Header/useMenu';
import { usePageAgentPanelControl } from '@/features/PageEditor/RightPanel/OverrideContext';
import { usePageEditorStore, useStoreApi } from '@/features/PageEditor/store';
import { usePageEditable } from '@/features/PageEditor/usePageEditable';
import { useDocumentStore } from '@/store/document';
import { editorSelectors } from '@/store/document/slices/editor';

import { LibraryItemHeader } from './LibraryItemHeader';
import { SpacesPageActionsMenu, useSpacesPageActions } from './SpacesPageActions';
import { SpacesPageTitle } from './SpacesPageTitle';

export const SpacesPageHeader = ({
  fileType,
  id,
  isCreator,
  isOwner,
  path,
  sharedEditor,
  updatedAt,
}: {
  fileType: string;
  id: string;
  isCreator: boolean;
  isOwner: boolean;
  path: string;
  sharedEditor?: boolean;
  updatedAt: Date;
}) => {
  const { t } = useTranslation('file');
  const store = useStoreApi();
  const [emoji, pageTitle] = usePageEditorStore((s) => [s.emoji, s.title]);
  const setTitle = usePageEditorStore((s) => s.setTitle);
  const flushMetaSave = usePageEditorStore((s) => s.flushMetaSave);
  const onDeleted = usePageEditorStore((s) => s.onDelete);
  const editable = usePageEditable();
  const canUseCopilot = useConversationStore((s) => s.composerTarget.writable);
  const comments = useDocumentComments();
  const commentsOpen = usePageEditorStore((s) => s.commentsPanelOpen);
  const setCommentsOpen = usePageEditorStore((s) => s.setCommentsPanelOpen);
  const { toggle } = usePageAgentPanelControl();
  const time = useDocumentStore(editorSelectors.lastUpdatedTime(id)) ?? updatedAt;
  const saveStatus = useDocumentStore(editorSelectors.saveStatus(id));
  const performSave = useDocumentStore((s) => s.performSave);
  const title = pageTitle || t('pageEditor.titlePlaceholder');
  const canRename = (isCreator || sharedEditor) && editable;
  const rename = (next: string) => {
    setTitle(next);
    flushMetaSave();
  };
  const { menuItems } = useMenu({
    includeFavorite: false,
    onOpenHistory: () => toggle(true),
  });
  const actions = useSpacesPageActions({
    canManage: isOwner && !sharedEditor,
    canRename,
    fileType,
    getMarkdown: () => store.getState().editor?.getDocument('markdown') as string | undefined,
    id,
    onDeleted,
    path,
    saveTitle: (next) =>
      performSave(id, { title: next }, { metadataOnly: true, saveSource: 'manual' }),
    title,
  });
  const sharedKeys = new Set(actions.map((item) => item?.key));
  const contextualActions = menuItems.filter(
    (item) =>
      item &&
      item.type !== 'divider' &&
      item.key !== 'page-info' &&
      !sharedKeys.has(item.key) &&
      (!sharedEditor || item.key === 'full-width'),
  );
  if (comments?.panelAvailable)
    contextualActions.push({
      checked: commentsOpen,
      icon: MessageSquareTextIcon,
      key: 'comments',
      label: t('pageEditor.comments.toggle'),
      onCheckedChange: setCommentsOpen,
      type: 'switch',
    });
  if (!sharedEditor && canUseCopilot)
    contextualActions.push({
      icon: SparklesIcon,
      key: 'copilot',
      label: t('pageEditor.history.backToCopilot'),
      onClick: () => {
        const page = store.getState();
        if (page.rightPanelMode === 'copilot') toggle();
        else {
          page.setRightPanelMode('copilot');
          toggle(true);
        }
      },
    });
  const fullWidth = contextualActions.find((item) => item?.key === 'full-width');
  const entries = [...actions, ...contextualActions].filter(
    (item) => item && item.type !== 'divider' && item.key !== 'full-width' && item.key !== 'delete',
  );
  const remove = [...actions, ...contextualActions].find((item) => item?.key === 'delete');
  const items: DropdownItem[] = [
    ...(fullWidth ? [fullWidth, { type: 'divider' as const }] : []),
    ...entries,
    ...(remove ? [{ type: 'divider' as const }, remove] : []),
  ];
  const updateStatus =
    saveStatus === 'failed' || saveStatus === 'saving' ? (
      <AutoSaveHint documentId={id} />
    ) : undefined;

  return (
    <LibraryItemHeader
      right={<SpacesPageActionsMenu items={items} title={title} />}
      updateStatus={updateStatus}
      updatedAt={time}
      favorite={{
        icon: emoji,
        path,
        snapshotReady: pageTitle !== undefined,
        targetId: id,
        title,
        type: 'page',
      }}
      title={
        <SpacesPageTitle
          key={canRename ? 'rename' : 'read-only'}
          title={title}
          onRename={canRename ? rename : undefined}
        />
      }
    />
  );
};
