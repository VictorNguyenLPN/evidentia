import type { PublicLawSearch } from '@lobechat/types';
import type { MarkdownProps } from '@lobehub/ui';
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { MarkdownMessage } from '@/features/Conversation/Markdown';

import type { CitationElement } from './answerCitationMarkup';
import { AnswerReferenceCitation } from './AnswerReference';
import {
  PUBLIC_LAW_CITATION_TAG,
  PublicLawCitation,
  rehypePublicLawCitations,
} from './publicLawCitation';
import { AnswerSources } from './PublicLawSources';
import { WEB_CITATION_TAG, webReferenceId, type WebReferenceResult } from './WebReferences';

interface AnswerMarkdownProps extends Omit<MarkdownProps, 'ref'> {
  generating?: boolean;
  messageId?: string;
  publicLaw?: PublicLawSearch;
  references?: ReactNode;
  web?: WebReferenceResult;
}

export const AnswerMarkdown = ({
  children,
  components,
  generating,
  messageId,
  publicLaw,
  rehypePlugins,
  references,
  web,
  ...props
}: AnswerMarkdownProps) => {
  const markdown = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);
  const hasWebCitations = !!(props.citations?.length || web?.sources.length);
  const hasReferences = Boolean(
    references ||
    web ||
    publicLaw?.references?.length ||
    publicLaw?.sources?.length ||
    publicLaw?.status === 'failed',
  );
  const legalReferences = publicLaw?.references;
  const webPlugin = web?.plugin;
  const markdownPlugins = useMemo<MarkdownProps['rehypePlugins']>(() => {
    if (!legalReferences?.length && !webPlugin) return rehypePlugins;
    const plugins: NonNullable<MarkdownProps['rehypePlugins']> = [];
    if (legalReferences?.length)
      plugins.push([rehypePublicLawCitations, legalReferences, !hasWebCitations]);
    if (webPlugin) plugins.push(webPlugin);
    return [...plugins, ...(rehypePlugins ?? [])];
  }, [hasWebCitations, legalReferences, rehypePlugins, webPlugin]);
  const markdownComponents = useMemo<MarkdownProps['components']>(() => {
    if (!messageId) return components;
    return Object.assign({}, components, {
      [PUBLIC_LAW_CITATION_TAG]: ({ node }: { node?: CitationElement }) => (
        <PublicLawCitation messageId={messageId} node={node} />
      ),
      [WEB_CITATION_TAG]: ({ node }: { node?: CitationElement }) => {
        const number = node?.properties.referenceNumber;
        const url = node?.properties.referenceUrl;
        const reference = web?.references.find(
          (item) => item.number === number && item.url === url,
        );
        if (!reference) return null;
        return (
          <AnswerReferenceCitation
            href={reference.url}
            number={reference.number}
            target={webReferenceId(messageId, reference.number, reference.url)}
            title={reference.title}
          />
        );
      },
    });
  }, [components, messageId, web]);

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
      <MarkdownMessage
        {...props}
        components={markdownComponents}
        data-assistant-markdown=""
        ref={markdown}
        rehypePlugins={markdownPlugins}
        citations={
          publicLaw?.webActivity || publicLaw?.attachmentAssessment ? undefined : props.citations
        }
      >
        {children}
      </MarkdownMessage>
      {!generating && settled && (
        <>
          {references}
          {messageId && (publicLaw || web) && typeof children === 'string' && (
            <AnswerSources
              content={children}
              hasWebCitations={hasWebCitations}
              key={messageId}
              messageId={messageId}
              publicLaw={publicLaw}
              web={web}
            />
          )}
        </>
      )}
    </>
  );
};
