import type { PublicLawSearch } from '@lobechat/types';
import { deserializeParts } from '@lobechat/utils';
import { type MarkdownProps } from '@lobehub/ui';
import { memo } from 'react';

import { LOADING_FLAT } from '@/const/message';

import { normalizeThinkTags, processWithArtifact } from '../../utils/markdown';
import { AnswerMarkdown } from './AnswerMarkdown';
import { ContentLoading } from './ContentLoading';
import { AnswerSources } from './PublicLawSources';
import { RichContentRenderer } from './RichContentRenderer';
import { useWebReferences } from './WebReferences';

const DisplayContent = memo<{
  addIdOnDOM?: boolean;
  content: string;
  generating?: boolean;
  hasImages?: boolean;
  id: string;
  isMultimodal?: boolean;
  isToolCallGenerating?: boolean;
  markdownProps?: Omit<MarkdownProps, 'className' | 'style' | 'children'>;
  publicLaw?: PublicLawSearch;
  tempDisplayContent?: string;
}>(
  ({
    markdownProps,
    content,
    generating,
    isToolCallGenerating,
    hasImages,
    isMultimodal,
    publicLaw,
    tempDisplayContent,
    id,
  }) => {
    const message = normalizeThinkTags(processWithArtifact(content));
    const web = useWebReferences(generating ? undefined : id, message);
    if (isToolCallGenerating) return;

    if (content === LOADING_FLAT) return generating ? <ContentLoading active id={id} /> : null;
    if (!content && !hasImages) return <ContentLoading active={generating} id={id} />;

    const contentParts = isMultimodal ? deserializeParts(tempDisplayContent || content) : null;

    return contentParts ? (
      <>
        <RichContentRenderer parts={contentParts} />
        {!generating && (publicLaw || web) && (
          <AnswerSources
            content={message}
            hasWebCitations={!!markdownProps?.citations?.length}
            key={id}
            messageId={id}
            publicLaw={publicLaw}
            web={web}
          />
        )}
      </>
    ) : (
      <AnswerMarkdown
        {...markdownProps}
        generating={generating}
        messageId={id}
        publicLaw={publicLaw}
        web={web}
      >
        {message}
      </AnswerMarkdown>
    );
  },
);

export { DisplayContent };
