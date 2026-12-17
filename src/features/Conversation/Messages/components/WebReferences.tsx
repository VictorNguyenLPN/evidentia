import type { AssistantContentBlock, GroundingSearch } from '@lobechat/types';
import { isRecord } from '@lobechat/utils';
import * as stylex from '@stylexjs/stylex';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import { visit } from 'unist-util-visit';

import { dataSelectors, useConversationStore } from '../../store';
import { indexDisplayMessages } from '../../store/slices/data/messageIndex';
import {
  type CitationElement,
  type CitationRoot,
  renderCitationMarkup,
} from './answerCitationMarkup';
import { AnswerReference, AnswerReferenceExcerpt } from './AnswerReference';

const styles = stylex.create({
  fallback: { paddingBlockStart: 12 },
});

const markdown = remark().use(remarkGfm).use(remarkRehype);
export const WEB_CITATION_TAG = 'web-source-citation';

interface WebSource {
  excerpt?: string;
  title: string;
  url: string;
}

interface WebReference extends WebSource {
  number: number;
}

export const webReferenceId = (messageId: string, number: number, url: string) =>
  `web-reference-${encodeURIComponent(messageId)}-${number}-${encodeURIComponent(url)}`;

const parseWebUrl = (value: unknown) => {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return;
  try {
    const url = new URL(value);
    if (!url.username && !url.password) return url;
  } catch {
    return;
  }
};

const collectSources = (
  messageId: string,
  blocks?: AssistantContentBlock[],
  search?: GroundingSearch | null,
) => {
  const sources = new Map<string, WebSource>();
  const numbered = new Map<number, string>();
  const add = (value: unknown, title: unknown, excerpt?: unknown) => {
    const url = parseWebUrl(value);
    if (!url) return;
    const source = sources.get(url.href);
    if (!source || (!source.excerpt && typeof excerpt === 'string' && excerpt.trim()))
      sources.set(url.href, {
        excerpt: typeof excerpt === 'string' ? excerpt.trim().slice(0, 300) : undefined,
        title: typeof title === 'string' && title.trim() ? title : (source?.title ?? url.hostname),
        url: url.href,
      });
    return url.href;
  };
  for (const citation of search?.citations ?? []) add(citation.url, citation.title);
  let searchCount = 0;
  for (const block of blocks ?? []) {
    if (block.id === messageId) break;
    for (const tool of block.tools ?? []) {
      const state: unknown = tool.result?.state;
      if (tool.identifier !== 'lobe-web-browsing' || tool.result?.error || !isRecord(state))
        continue;

      const results = Array.isArray(state.referenceSources)
        ? state.referenceSources
        : state.results;
      if (!Array.isArray(results) || !results.length) continue;
      if (tool.apiName === 'search') searchCount++;
      for (const result of results) {
        if (!isRecord(result)) continue;
        const page = isRecord(result.data) ? result.data : result;
        if (page.errorMessage) continue;
        const url = add(page.url, page.title, page.excerpt ?? page.content);
        if (url && typeof page.citationNumber === 'number') numbered.set(page.citationNumber, url);
      }
    }
  }
  // Result numbers are local to a search. An explicit URL disambiguates results from
  // multiple searches, provider citations, and numbered legal references.
  if (searchCount !== 1 || search?.citations?.length || search?.publicLaw?.references?.length)
    numbered.clear();
  return { numbered, sources };
};

const citationNode = (number: number, url: string): CitationElement => ({
  children: [{ type: 'text', value: `[${number}]` }],
  properties: { referenceNumber: number, referenceUrl: url },
  tagName: WEB_CITATION_TAG,
  type: 'element',
});

const resolveReferences = (
  content: string,
  { numbered, sources }: ReturnType<typeof collectSources>,
) => {
  const fromBare = (number: number) => {
    const url = numbered.get(number);
    if (url) return citationNode(number, url);
  };
  const plugin = () => (tree: CitationRoot) =>
    renderCitationMarkup(
      tree,
      (number, href) => {
        const url = parseWebUrl(href)?.href;
        if (url && sources.has(url)) return citationNode(number, url);
      },
      numbered.size ? fromBare : undefined,
    );
  const tree = markdown.runSync(markdown.parse(content));
  plugin()(tree);

  const references = new Map<string, WebReference>();
  visit(tree, 'element', ({ properties, tagName }) => {
    const { referenceNumber, referenceUrl } = properties;
    if (
      tagName !== WEB_CITATION_TAG ||
      typeof referenceNumber !== 'number' ||
      typeof referenceUrl !== 'string'
    )
      return;
    const source = sources.get(referenceUrl);
    if (source)
      references.set(webReferenceId('', referenceNumber, referenceUrl), {
        ...source,
        number: referenceNumber,
      });
  });
  return {
    plugin,
    references: [...references.values()].sort((a, b) => a.number - b.number),
    sources: [...sources.values()],
  };
};

export const useWebReferences = (messageId?: string, content?: string) => {
  const blocks = useConversationStore((s) =>
    messageId
      ? indexDisplayMessages(s.displayMessages).groupOfBlock.get(messageId)?.children
      : undefined,
  );
  const search = useConversationStore((s) =>
    messageId ? dataSelectors.getDbMessageById(messageId)(s)?.search : undefined,
  );
  return useMemo(() => {
    if (!messageId || !content) return;
    const collected = collectSources(messageId, blocks, search);
    if (collected.sources.size) return { ...resolveReferences(content, collected), messageId };
  }, [blocks, content, messageId, search]);
};

export type WebReferenceResult = NonNullable<ReturnType<typeof useWebReferences>>;

export const WebReferenceRow = ({
  messageId,
  reference,
}: {
  messageId: string;
  reference: WebReference;
}) => {
  const { t } = useTranslation('chat');
  const { excerpt, number, title, url } = reference;
  const domain = new URL(url).hostname;
  return (
    <AnswerReference
      id={webReferenceId(messageId, number, url)}
      number={number}
      preview={excerpt || domain}
      title={title}
    >
      <AnswerReferenceExcerpt>{excerpt || domain}</AnswerReferenceExcerpt>
      <a href={url} rel="noopener noreferrer" target="_blank">
        {t('search.openSource')}
      </a>
    </AnswerReference>
  );
};

export const WebResultsFallback = ({ sources }: { sources: WebSource[] }) => {
  const { t } = useTranslation('chat');
  return (
    <details {...stylex.props(styles.fallback)}>
      <summary>{t('search.retrievedSources')}</summary>
      <ul>
        {sources.map(({ title, url }) => (
          <li key={url}>
            <a href={url} rel="noopener noreferrer" target="_blank">
              {title}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
};
