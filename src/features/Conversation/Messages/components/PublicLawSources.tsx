import type { PublicLawReference, PublicLawSearch } from '@lobechat/types';
import { Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronRight, ListChecks, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { LegalText } from '@/features/SharedLegal/LegalText';
import { legalSectionId } from '@/features/SharedLegal/toc';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import { useDensity } from '@/styles/density';
import { densityTokens } from '@/styles/density.stylex';

import { StepStatusBox } from '../../components/StepStatusBox';
import { STEP_TRIGGER_STYLES } from '../../components/stepTriggerStyles';
import { useConversationStore } from '../../store';
import { normalizeThinkTags, processWithArtifact } from '../../utils/markdown';
import { selectCitedPublicLawSources } from './publicLawCitation';
import { publicLawReferenceId, resolveReferenceArticle } from './publicLawReference';

const styles = stylex.create({
  section: {
    // borderTopColor: cssVar.colorBorderSecondary,
    // borderTopStyle: 'solid',
    // borderTopWidth: 1,
    paddingBlockStart: 12,
  },
  list: { margin: 0, paddingInlineStart: 22 },
  entry: { marginBlockStart: 4 },
  detail: { color: cssVar.colorTextSecondary },
  decisionExplanation: { color: cssVar.colorTextSecondary, overflowWrap: 'anywhere' },
  references: { listStyle: 'none', margin: 0, padding: 0 },
  reference: {
    fontSize: densityTokens['--lobe-density-font-size'],
    lineHeight: densityTokens['--lobe-density-line-height'],
    scrollMarginBlock: 16,
  },
  columns: {
    alignItems: 'start',
    columnGap: densityTokens['--lobe-density-gap'],
    gridTemplateColumns: 'max-content minmax(0, 1fr) 16px',
  },
  summary: {
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillTertiary },
    borderRadius: cssVar.borderRadius,
    cursor: 'pointer',
    display: { 'default': 'grid', '::-webkit-details-marker': 'none' },
    listStyle: 'none',
    paddingBlock: densityTokens['--lobe-density-gap'],
  },
  lines: { minWidth: 0 },
  label: { display: 'block' },
  referenceText: { fontWeight: 500, overflowWrap: 'anywhere' },
  preview: {
    color: cssVar.colorTextSecondary,
    display: 'block',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  chevronOpen: { transform: 'rotate(90deg)' },
  bodyRow: { display: 'grid', paddingBlockEnd: densityTokens['--lobe-density-gap'] },
  numberSpacer: { visibility: 'hidden' },
  body: { color: cssVar.colorTextSecondary, minWidth: 0 },
  excerpt: {
    marginBlockStart: 0,
    marginBlockEnd: `calc(${densityTokens['--lobe-density-content-gap']} / 2)`,
    whiteSpace: 'pre-wrap',
  },
});

export const PublicLawSearchStatus = ({
  search: { decisionExplanation, status, webDecision },
}: {
  search: PublicLawSearch;
}) => {
  const { t } = useTranslation('chat');
  const { density } = useDensity();
  const steps = [
    {
      explanation: status === 'skipped' ? decisionExplanation : undefined,
      icon: status === 'skipped' ? ListChecks : Search,
      label: t(`publicLawSearch.${status}`),
    },
  ];
  // Unavailable can also mean the decision failed before a lookup was selected.
  if (
    status === 'found' ||
    status === 'empty' ||
    status === 'failed' ||
    (status === 'unavailable' && decisionExplanation)
  ) {
    steps.unshift({
      explanation: decisionExplanation,
      icon: ListChecks,
      label: t('publicLawSearch.decision'),
    });
  }
  if (webDecision) {
    steps.push({
      explanation: webDecision.explanation,
      icon: ListChecks,
      label: t(webDecision.selected ? 'publicLawSearch.webSelected' : 'publicLawSearch.webSkipped'),
    });
  }

  return (
    <Flexbox gap={4} role="status">
      {steps.map(({ explanation, icon, label }) => (
        <Flexbox
          horizontal
          align={explanation ? 'flex-start' : 'center'}
          gap={6}
          key={label}
          style={STEP_TRIGGER_STYLES[density].trigger}
        >
          <StepStatusBox>
            <Icon color={cssVar.colorTextSecondary} icon={icon} />
          </StepStatusBox>
          <Flexbox gap={2}>
            <Text type="secondary">{label}</Text>
            {explanation && (
              <span {...stylex.props(styles.decisionExplanation)}>{explanation}</span>
            )}
          </Flexbox>
        </Flexbox>
      ))}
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
  const { articlePath, documentId, documentUpdatedAt, excerpts, number, title } = reference;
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
          {...stylex.props(styles.columns, styles.summary)}
          aria-label={t('publicLawSearch.openReference', { number, title: heading ?? title })}
          onClick={() => setScrollState({ autoScrollDetached: true })}
        >
          <span {...stylex.props(styles.referenceText)}>[{number}]</span>
          <span {...stylex.props(styles.lines)}>
            <span {...stylex.props(styles.label, styles.referenceText)}>
              {heading ? `${heading} · ${title}` : title}
            </span>
            {!open && <span {...stylex.props(styles.preview)}>{excerpts[0]}</span>}
          </span>
          <Icon
            className={stylex.props(open && styles.chevronOpen).className}
            icon={ChevronRight}
            size={16}
          />
        </summary>
        {open && (
          <div {...stylex.props(styles.columns, styles.bodyRow)}>
            <span aria-hidden {...stylex.props(styles.referenceText, styles.numberSpacer)}>
              [{number}]
            </span>
            <div {...stylex.props(styles.body, styles.referenceText)}>
              {article ? (
                <LegalText
                  body={{ preamble: [], sections: [article.section] }}
                  showAnchors={false}
                  variant="reference"
                />
              ) : (
                excerpts.map((excerpt) => (
                  <p {...stylex.props(styles.excerpt)} key={excerpt}>
                    {excerpt}
                  </p>
                ))
              )}
              <Link to={href}>{t('publicLawSearch.openDocument')}</Link>
            </div>
          </div>
        )}
      </details>
    </li>
  );
};

export const PublicLawSources = ({
  content,
  hasWebCitations,
  messageId,
  search,
}: {
  content: string;
  hasWebCitations: boolean;
  messageId: string;
  search: PublicLawSearch;
}) => {
  const { t } = useTranslation('chat');
  const { references, sources } = useMemo(
    () =>
      selectCitedPublicLawSources(
        normalizeThinkTags(processWithArtifact(content)),
        search,
        !hasWebCitations,
      ),
    [content, hasWebCitations, search],
  );
  if (!references?.length && !sources?.length) return null;

  const heading = t('publicLawSearch.sources');
  return (
    <section {...stylex.props(styles.section)} aria-label={heading}>
      <Text strong>{heading}</Text>
      {references?.length ? (
        <ol {...stylex.props(styles.references)}>
          {references.map((reference) => (
            <Reference key={reference.number} messageId={messageId} reference={reference} />
          ))}
        </ol>
      ) : (
        <ol {...stylex.props(styles.list)}>
          {sources?.map(({ documentId, identity, title }) => (
            <li {...stylex.props(styles.entry)} key={documentId}>
              <Link to={publicDocumentPath(documentId)}>{title}</Link>
              {identity && identity !== title && (
                <span {...stylex.props(styles.detail)}> · {identity}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
