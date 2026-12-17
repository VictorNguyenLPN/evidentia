import { deserializeParts } from '@lobechat/utils';
import { type MarkdownProps } from '@lobehub/ui';
import { memo, type ReactNode } from 'react';

import { LOADING_FLAT } from '@/const/message';

import { normalizeThinkTags, processWithArtifact } from '../../utils/markdown';
import { AnswerMarkdown } from './AnswerMarkdown';
import { ContentLoading } from './ContentLoading';
import { RichContentRenderer } from './RichContentRenderer';

const DisplayContent = memo<{
  addIdOnDOM?: boolean;
  content: string;
  generating?: boolean;
  hasImages?: boolean;
  id: string;
  isMultimodal?: boolean;
  isToolCallGenerating?: boolean;
  markdownProps?: Omit<MarkdownProps, 'className' | 'style' | 'children'>;
  references?: ReactNode;
  tempDisplayContent?: string;
}>(
  ({
    markdownProps,
    content,
    generating,
    isToolCallGenerating,
    hasImages,
    isMultimodal,
    references,
    tempDisplayContent,
    id,
  }) => {
    const message = normalizeThinkTags(processWithArtifact(content));
    if (isToolCallGenerating) return;

    if (content === LOADING_FLAT) return generating ? <ContentLoading active id={id} /> : null;
    if (!content && !hasImages) return <ContentLoading active={generating} id={id} />;

    const contentParts = isMultimodal ? deserializeParts(tempDisplayContent || content) : null;

    return contentParts ? (
      <>
        <RichContentRenderer parts={contentParts} />
        {!generating && references}
      </>
    ) : (
      <AnswerMarkdown {...markdownProps} generating={generating} references={references}>
        {message}
      </AnswerMarkdown>
    );
  },
);

export { DisplayContent };
