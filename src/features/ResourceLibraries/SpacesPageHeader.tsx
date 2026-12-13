import { toast } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { useConversationStore } from '@/features/Conversation/store';
import { AutoSaveHint } from '@/features/EditorCanvas';
import { useMenu } from '@/features/PageEditor/Header/useMenu';
import { usePageAgentPanelControl } from '@/features/PageEditor/RightPanel/OverrideContext';
import { usePageEditorStore } from '@/features/PageEditor/store';
import { usePageEditable } from '@/features/PageEditor/usePageEditable';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useDocumentStore } from '@/store/document';
import { editorSelectors } from '@/store/document/slices/editor';

import { LibraryItemHeader } from './LibraryItemHeader';
import { PageSettingsButton } from './PageSettingsButton';
import { SpacesPageTitle } from './SpacesPageTitle';

export const SpacesPageHeader = ({
  isCreator,
  id,
  path,
  sharedEditor,
  updatedAt,
}: {
  id: string;
  isCreator: boolean;
  path: string;
  sharedEditor?: boolean;
  updatedAt: Date;
}) => {
  const { t } = useTranslation(['file', 'common']);
  const [emoji, pageTitle] = usePageEditorStore((s) => [s.emoji, s.title]);
  const setTitle = usePageEditorStore((s) => s.setTitle);
  const flushMetaSave = usePageEditorStore((s) => s.flushMetaSave);
  const editable = usePageEditable();
  const canUseCopilot = useConversationStore((s) => s.composerTarget.writable);
  const { toggle } = usePageAgentPanelControl();
  const time = useDocumentStore(editorSelectors.lastUpdatedTime(id)) ?? updatedAt;
  const saveStatus = useDocumentStore(editorSelectors.saveStatus(id));
  const workspace = useActiveWorkspaceSlug();
  const title = pageTitle || t('pageEditor.titlePlaceholder');
  const canRename = (isCreator || sharedEditor) && editable;
  const rename = (next: string) => {
    setTitle(next);
    flushMetaSave();
  };
  const { menuItems } = useMenu({
    includeFavorite: false,
    onCopyLink: () => {
      void navigator.clipboard
        .writeText(new URL(buildWorkspaceAwarePath(path, workspace), window.location.origin).href)
        .then(
          () => toast.success(t('pageEditor.linkCopied')),
          () => toast.error(t('operationFailed', { ns: 'common' })),
        );
    },
    onOpenHistory: () => toggle(true),
  });
  const updateStatus =
    saveStatus === 'failed' || saveStatus === 'saving' ? (
      <AutoSaveHint documentId={id} />
    ) : undefined;

  return (
    <LibraryItemHeader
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
      right={
        <PageSettingsButton
          actions={sharedEditor ? undefined : menuItems}
          title={title}
          updatedAt={time}
          onToggleCopilot={!sharedEditor && canUseCopilot ? () => toggle() : undefined}
        />
      }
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
