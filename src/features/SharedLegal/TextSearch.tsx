import {
  SHARED_LEGAL_TEXT_MAX_PAGE,
  SHARED_LEGAL_TEXT_MAX_QUERY,
  SHARED_LEGAL_TEXT_MIN_QUERY,
} from '@lobechat/types';
import { Button, Empty, Flexbox, Input, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';

import { catalogueLayout } from './catalogueLayout';
import { LEGAL_PREAMBLE_ID, legalSectionId } from './toc';

const styles = stylex.create({
  controls: { display: 'flex', gap: 8, maxWidth: 640 },
  results: {
    listStyle: 'none',
    marginBlock: 0,
    maxWidth: 920,
    paddingInlineStart: 0,
  },
  hit: {
    borderBlockEndColor: cssVar.colorBorderSecondary,
    borderBlockEndStyle: 'solid',
    borderBlockEndWidth: 1,
    overflowWrap: 'anywhere',
    paddingBlock: 16,
  },
  snippet: { color: cssVar.colorTextSecondary, marginBlockStart: '8px', marginBlockEnd: '0' },
  match: { backgroundColor: cssVar.colorWarningBg, color: cssVar.colorText },
});

const QueryForm = ({ query, submit }: { query: string; submit: (query: string) => void }) => {
  const { t } = useTranslation('file');
  const [draft, setDraft] = useState(query);
  const canSearch = draft.trim().length >= SHARED_LEGAL_TEXT_MIN_QUERY;
  return (
    <form
      {...stylex.props(styles.controls)}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSearch) submit(draft.trim());
      }}
    >
      <Input
        aria-label={t('sharedLegal.textQuery')}
        maxLength={SHARED_LEGAL_TEXT_MAX_QUERY}
        placeholder={t('sharedLegal.textQuery')}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button disabled={!canSearch} htmlType="submit" variant="primary">
        {t('sharedLegal.searchText')}
      </Button>
    </form>
  );
};

export const TextSearch = () => {
  const { t } = useTranslation('file');
  const { workspaceSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const query = (params.get('text') ?? '').slice(0, SHARED_LEGAL_TEXT_MAX_QUERY).trim();
  const requestedPage = Number(params.get('textPage'));
  const page =
    Number.isInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= SHARED_LEGAL_TEXT_MAX_PAGE
      ? requestedPage
      : 1;
  const input = query.length >= SHARED_LEGAL_TEXT_MIN_QUERY ? { page, query } : null;
  const sync = legalDocumentActions.useTextSearch(input);
  const result = useLegalDocumentStore(legalDocumentSelectors.textSearch(input));
  const search = (value: string, page: number) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('text', value);
      if (page === 1) next.delete('textPage');
      else next.set('textPage', String(page));
      return next;
    });

  return (
    <Flexbox gap={12} {...stylex.props(catalogueLayout.root)}>
      <QueryForm key={query} query={query} submit={(value) => search(value, 1)} />
      {!input ? (
        <Text type="secondary">
          {t('sharedLegal.textSearchHelp', { count: SHARED_LEGAL_TEXT_MIN_QUERY })}
        </Text>
      ) : (
        <AsyncBoundary
          data={result}
          error={sync.error}
          isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
          onRetry={sync.revalidate}
        >
          {!!result && (
            <>
              {!!sync.error && (
                <AsyncError error={sync.error} variant="inline" onRetry={sync.revalidate} />
              )}
              {result.hits.length ? (
                <ul {...stylex.props(styles.results)}>
                  {result.hits.map((hit) => {
                    const anchor = hit.path.length ? legalSectionId(hit.path) : LEGAL_PREAMBLE_ID;
                    return (
                      <li key={`${hit.id}:${anchor}`} {...stylex.props(styles.hit)}>
                        <Link
                          to={{
                            hash: `#${anchor}`,
                            pathname: buildWorkspaceAwarePath(
                              publicDocumentPath(hit.id),
                              workspaceSlug,
                            ),
                            search: params.toString(),
                          }}
                        >
                          {hit.title}
                        </Link>
                        <div>
                          <Text type="secondary">
                            {[hit.identity, hit.issueDate, hit.section ?? t('sharedLegal.preamble')]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                        </div>
                        <p {...stylex.props(styles.snippet)}>
                          {hit.snippet.slice(0, hit.match.start)}
                          <mark {...stylex.props(styles.match)}>
                            {hit.snippet.slice(hit.match.start, hit.match.end)}
                          </mark>
                          {hit.snippet.slice(hit.match.end)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Empty description={t('sharedLegal.noTextMatches')} />
              )}
              {(page > 1 || result.hasMore) && (
                <Flexbox horizontal align="center" gap={8}>
                  <Button disabled={page <= 1} onClick={() => search(query, page - 1)}>
                    {t('sharedLegal.textPrevious')}
                  </Button>
                  <Text aria-live="polite" type="secondary">
                    {t('sharedLegal.textPage', { page })}
                  </Text>
                  <Button disabled={!result.hasMore} onClick={() => search(query, page + 1)}>
                    {t('sharedLegal.textNext')}
                  </Button>
                </Flexbox>
              )}
            </>
          )}
        </AsyncBoundary>
      )}
    </Flexbox>
  );
};
