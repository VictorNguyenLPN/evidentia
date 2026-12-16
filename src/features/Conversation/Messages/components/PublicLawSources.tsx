import type { PublicLawReference, PublicLawSearch } from '@lobechat/types';
import { Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { LegalText } from '@/features/SharedLegal/LegalText';
import { legalSectionId } from '@/features/SharedLegal/toc';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';

import { useConversationStore } from '../../store';
import { publicLawReferenceId, resolveReferenceArticle } from './publicLawReference';

const styles = stylex.create({
  section: {
    borderTopColor: cssVar.colorBorderSecondary,
    borderTopStyle: 'solid',
    borderTopWidth: 1,
    paddingBlockStart: 12,
  },
  list: { margin: 0, paddingInlineStart: 22 },
  entry: { marginBlockStart: 4 },
  detail: { color: cssVar.colorTextSecondary },
  references: { listStyle: 'none', margin: 0, padding: 0 },
  reference: {
    // borderBottomColor: cssVar.colorBorderSecondary,
    // borderBottomStyle: 'solid',
    // borderBottomWidth: 1,
    scrollMarginBlock: 16,
  },
  summary: {
    alignItems: 'start',
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillTertiary },
    borderRadius: cssVar.borderRadius,
    cursor: 'pointer',
    display: { 'default': 'grid', '::-webkit-details-marker': 'none' },
    gap: 8,
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    listStyle: 'none',
    paddingBlock: 8,
    // paddingInline: 6,
  },
  number: {
    color: cssVar.colorTextSecondary,
    fontVariantNumeric: 'tabular-nums',
  },
  lines: { minWidth: 0 },
  label: { display: 'block', fontWeight: 500, overflowWrap: 'anywhere' },
  preview: {
    color: cssVar.colorTextSecondary,
    display: 'block',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  chevronOpen: { transform: 'rotate(90deg)' },
  body: { paddingBlockEnd: 12, paddingInline: 12 },
  referenceText: {
    maxHeight: 'min(32vh, 18rem)',
    overflowY: 'auto',
    overscrollBehaviorY: 'contain',
  },
  excerpt: { marginBlock: 6, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' },
});

export const PublicLawSearchStatus = ({ search }: { search: PublicLawSearch }) => {
  const { t } = useTranslation('chat');
  return (
    <Flexbox horizontal align="center" gap={6}>
      <Icon icon={Search} />
      <Text type="secondary">
        <span role="status">{t(`publicLawSearch.${search.status}`)}</span>
      </Text>
    </Flexbox>
  );
};

const Reference = ({
  messageId,
  reference,
}: {
  messageId: string;
  reference: PublicLawReference;
}) => {
  const { t } = useTranslation('chat');
  const [open, setOpen] = useState(false);
  const setScrollState = useConversationStore((s) => s.setScrollState);
  const {
    articlePath,
    documentId,
    documentUpdatedAt,
    excerpts,
    number,
    title,
    verificationStatus,
  } = reference;
  legalDocumentActions.useFetchDetail(
    open && articlePath && documentUpdatedAt ? documentId : undefined,
  );
  const document = useLegalDocumentStore(legalDocumentSelectors.detail(documentId));
  const article = open && document ? resolveReferenceArticle(document, reference) : undefined;
  const href = publicDocumentPath(documentId) + (article ? `#${legalSectionId(article.path)}` : '');
  const heading = articlePath?.at(-1);

  return (
    <li>
      <details
        id={publicLawReferenceId(messageId, number)}
        {...stylex.props(styles.reference)}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary
          {...stylex.props(styles.summary)}
          aria-label={t('publicLawSearch.openReference', { number, title: heading ?? title })}
          onClick={() => setScrollState({ autoScrollDetached: true })}
        >
          <span {...stylex.props(styles.number)}>[{number}]</span>
          <span {...stylex.props(styles.lines)}>
            <span {...stylex.props(styles.label)}>{heading ? `${heading} · ${title}` : title}</span>
            {!open && <span {...stylex.props(styles.preview)}>{excerpts[0]}</span>}
          </span>
          <Icon
            className={stylex.props(open && styles.chevronOpen).className}
            icon={ChevronRight}
            size={16}
          />
        </summary>
        {open && (
          <div {...stylex.props(styles.body)}>
            <div
              {...stylex.props(styles.referenceText)}
              aria-label={heading ?? title}
              role="region"
              tabIndex={0}
            >
              {article ? (
                <LegalText
                  body={{ preamble: [], sections: [article.section] }}
                  showAnchors={false}
                />
              ) : (
                excerpts.map((excerpt) => (
                  <p {...stylex.props(styles.excerpt)} key={excerpt}>
                    {excerpt}
                  </p>
                ))
              )}
            </div>
            <Link to={href}>{t('publicLawSearch.openDocument')}</Link>
            {verificationStatus === 'unverified' && (
              <span {...stylex.props(styles.detail)}> · {t('publicLawSearch.unverified')}</span>
            )}
          </div>
        )}
      </details>
    </li>
  );
};

export const PublicLawSources = ({
  messageId,
  search,
}: {
  messageId: string;
  search: PublicLawSearch;
}) => {
  const { t } = useTranslation('chat');
  if (!search.references?.length && !search.sources?.length) return null;

  const heading = t('publicLawSearch.sources');
  return (
    <section {...stylex.props(styles.section)} aria-label={heading}>
      <Text strong>{heading}</Text>
      {search.references?.length ? (
        <ol {...stylex.props(styles.references)}>
          {search.references.map((reference) => (
            <Reference key={reference.number} messageId={messageId} reference={reference} />
          ))}
        </ol>
      ) : (
        <ol {...stylex.props(styles.list)}>
          {search.sources?.map(({ documentId, identity, title, verificationStatus }) => (
            <li {...stylex.props(styles.entry)} key={documentId}>
              <Link to={publicDocumentPath(documentId)}>{title}</Link>
              {identity && identity !== title && (
                <span {...stylex.props(styles.detail)}> · {identity}</span>
              )}
              {verificationStatus === 'unverified' && (
                <span {...stylex.props(styles.detail)}> · {t('publicLawSearch.unverified')}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
