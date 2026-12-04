import type { IEditor } from '@lobehub/editor';
import { useEditor } from '@lobehub/editor/react';
import { memo, useEffect } from 'react';

import { EditorCanvas } from './EditorCanvas';

interface EditorModalContentProps {
  editorData?: unknown;
  onEditorReady: (editor: IEditor) => void;
  value?: string;
}

const EditorModalContent = memo<EditorModalContentProps>(({ editorData, onEditorReady, value }) => {
  const editor = useEditor();

  useEffect(() => {
    onEditorReady(editor);
  }, [editor, onEditorReady]);

  return <EditorCanvas defaultValue={value} editor={editor} editorData={editorData} />;
});

EditorModalContent.displayName = 'EditorModalContent';

export { EditorModalContent };
