import { memo } from 'react';

import { TypoBar as EditorTypoBar } from '@/features/EditorCanvas/TypoBar';
import { useDensityTokens } from '@/styles/density';

import { useChatInputStore } from '../store';

const TypoBar = memo(() => {
  const editor = useChatInputStore((s) => s.editor);
  const { controlHeight, headerActionSmallSize } = useDensityTokens();

  return (
    <EditorTypoBar
      actionSize={{ blockSize: controlHeight, size: headerActionSmallSize.size }}
      editor={editor}
    />
  );
});

TypoBar.displayName = 'TypoBar';

export { TypoBar };
