import { memo, useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { openEditorModal } from '@/features/EditorModal';

import { useConversationStore } from '../../../store';

export interface EditStateProps {
  content: string;
  editorData?: unknown;
  id: string;
}

const EditState = memo<EditStateProps>(({ id, content, editorData }) => {
  const { t } = useTranslation('chat');
  const [toggleMessageEditing, updateMessageContent] = useConversationStore((s) => [
    s.toggleMessageEditing,
    s.modifyMessageContent,
  ]);

  // Read through an effect event: the editor snapshots the
  // message when it opens, so a re-render of the streaming group must not tear
  // down and reopen a modal the user is typing in.
  const openEditor = useEffectEvent(() =>
    openEditorModal({
      editorData,
      title: t('editMessage.title'),
      value: content ? String(content) : '',
      onClose: () => toggleMessageEditing(id, false),
      onConfirm: async (value, newEditorData) => {
        if (!id) return;
        await updateMessageContent(id, value, newEditorData as Record<string, any> | undefined);
        toggleMessageEditing(id, false);
      },
    }),
  );

  useEffect(() => {
    if (!id) return;
    const instance = openEditor();
    return () => instance.close();
  }, [id]);

  return null;
});

export { EditState };
