import type { MarkdownProps } from '@lobehub/ui';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import { MarkdownMessage } from '@/features/Conversation/Markdown';

interface AnswerMarkdownProps extends Omit<MarkdownProps, 'ref'> {
  generating?: boolean;
  references?: ReactNode;
}

export const AnswerMarkdown = ({ generating, references, ...props }: AnswerMarkdownProps) => {
  const markdown = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);
  const hasReferences = Boolean(references);

  useLayoutEffect(() => {
    const root = markdown.current;
    if (!root || !hasReferences || generating) {
      setSettled(false);
      return;
    }

    // Markdown keeps its Streamdown renderer mounted while it drains the fade
    // after generation ends. Wait for the static renderer to commit the reply.
    const revealReferences = () => {
      if (root.querySelector(':scope > .streamdown-animated')) return;
      observer.disconnect();
      setSettled(true);
    };
    const observer = new MutationObserver(revealReferences);
    observer.observe(root, { childList: true });
    revealReferences();
    return () => observer.disconnect();
  }, [generating, hasReferences]);

  return (
    <>
      <MarkdownMessage {...props} data-assistant-markdown="" ref={markdown} />
      {!generating && settled && references}
    </>
  );
};
