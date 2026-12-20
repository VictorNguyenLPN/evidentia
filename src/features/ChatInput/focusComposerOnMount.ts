import type { IEditor } from '@lobehub/editor';

export const focusComposerOnMount = (editor: IEditor) => {
  const root = editor.getRootElement();
  if (!root?.isConnected || !root.isContentEditable) return;

  const { activeElement, body } = root.ownerDocument;
  if (activeElement === body) editor.focus();
};
