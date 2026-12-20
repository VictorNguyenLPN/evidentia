import type { IEditor } from '@lobehub/editor';
import { describe, expect, it, vi } from 'vitest';

import { focusComposerOnMount } from './focusComposerOnMount';

describe('focusComposerOnMount', () => {
  it('only focuses a mounted editable composer when the document has no other focus', () => {
    const root = document.createElement('div');
    const trigger = document.createElement('button');
    Object.defineProperty(root, 'isContentEditable', { value: true });
    const focus = vi.fn();
    const editor = { focus, getRootElement: () => root } as unknown as IEditor;

    focusComposerOnMount(editor);
    expect(focus).not.toHaveBeenCalled();

    document.body.append(root, trigger);
    try {
      trigger.focus();
      focusComposerOnMount(editor);
      expect(focus).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(trigger);

      trigger.blur();
      focusComposerOnMount(editor);
      expect(focus).toHaveBeenCalledOnce();
    } finally {
      root.remove();
      trigger.remove();
    }
  });
});
