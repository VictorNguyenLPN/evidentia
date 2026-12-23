import type {
  PublicLawProcessingCandidate,
  PublicLawReference,
  PublicLawSearch,
  WebSearchActivity,
} from '@lobechat/types';
import { Button, Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ArrowRight, GitFork, Layers2, ListChecks, type LucideIcon, Search } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { revokeWebSearchConsent } from '@/features/Conversation/webSearchConsent/request';
import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { legalSectionId } from '@/features/SharedLegal/toc';
import defaultChat from '@/locales/default/chat';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import { useDensity } from '@/styles/density';

import { StepStatusBox } from '../../components/StepStatusBox';
import { STEP_TRIGGER_STYLES } from '../../components/stepTriggerStyles';
import {
  AnswerReference,
  AnswerReferenceExcerpt,
  AnswerReferenceList,
  AnswerReferenceSection,
} from './AnswerReference';
import { selectCitedPublicLawSources } from './publicLawCitation';
import {
  publicLawProcessingLabel,
  publicLawReferenceId,
  publicLawReferenceLabel,
  resolveReferenceArticle,
} from './publicLawReference';
import { webReferenceId, type WebReferenceResult, WebReferenceRow } from './WebReferences';

const styles = stylex.create({
  list: { margin: 0, paddingInlineStart: 22 },
  entry: { marginBlockStart: 4 },
  detail: { color: cssVar.colorTextSecondary },
  decisionExplanation: { color: cssVar.colorTextSecondary, overflowWrap: 'anywhere' },
  processingLink: {
    color: cssVar.colorTextSecondary,
    fontSize: '0.875em',
    overflowWrap: 'anywhere',
    textDecoration: { 'default': 'none', ':hover': 'underline', ':focus-visible': 'underline' },
    textUnderlineOffset: '0.15em',
  },
  processingList: {
    alignItems: 'baseline',
    columnGap: 14,
    display: 'flex',
    flexWrap: 'wrap',
    listStyle: 'none',
    margin: 0,
    padding: 0,
    rowGap: 2,
  },
  processingItem: { maxWidth: '100%' },
  processingRelation: {
    alignItems: 'center',
    columnGap: 6,
    display: 'inline-flex',
    flexWrap: 'wrap',
  },
  stepBody: { flex: '1', minWidth: 0 },
  sourceLink: {
    color: {
      'default': cssVar.colorTextSecondary,
      ':hover': cssVar.colorText,
      ':focus-visible': cssVar.colorText,
    },
    fontSize: '0.875em',
    fontWeight: 400,
    overflowWrap: 'anywhere',
    textDecoration: 'underline',
    textUnderlineOffset: '0.15em',
  },
});

export const PublicLawSearchStatus = ({ search }: { search: PublicLawSearch }) => {
  const {
    decisionExplanation,
    processingSteps,
    references,
    sources,
    status,
    webActivity,
    webDecision,
  } = search;
  const { t } = useTranslation('chat');
  const { density } = useDensity();
  const steps: {
    details?: ReactNode;
    explanation?: string;
    icon: LucideIcon;
    label: string;
    showSources?: boolean;
  }[] = [];
  // Unavailable can also mean the decision failed before a lookup was selected.
  if (
    !processingSteps?.length &&
    (status === 'found' ||
      status === 'empty' ||
      status === 'failed' ||
      (status === 'unavailable' && decisionExplanation))
  ) {
    steps.push({
      explanation: decisionExplanation,
      icon: ListChecks,
      label: t('publicLawSearch.decision'),
    });
  }
  const chunks = new Map<string, PublicLawProcessingCandidate | PublicLawReference>();
  for (const chunk of search.processingCandidates ?? []) chunks.set(chunk.chunkId, chunk);
  for (const reference of references ?? [])
    if (reference.chunkId) chunks.set(reference.chunkId, reference);

  for (const { candidates, kind, status: stepStatus } of processingSteps ?? []) {
    let items: ProcessingSource[] | undefined;
    if (kind === 'graph')
      items = search.amendmentLookup?.changes.map(
        ({ affectedDocumentId, affectedIdentity, amendingDocument, relationLabel }) => ({
          ...amendingDocument,
          target: {
            documentId: affectedDocumentId,
            label:
              affectedIdentity.trim() ||
              sources?.find(({ documentId }) => documentId === affectedDocumentId)?.title ||
              affectedDocumentId,
            relationLabel,
          },
        }),
      );
    else if (kind === 'selected') items = references;
    else
      items = candidates?.flatMap(({ chunkId }) => {
        const chunk = chunks.get(chunkId);
        return chunk ? [chunk] : [];
      });
    const stepKey = `publicLawSearch.step.${kind}` as const;
    const statusKey =
      stepStatus === 'found' ? undefined : (`publicLawSearch.stepStatus.${stepStatus}` as const);
    steps.push({
      details: items?.length ? <ProcessingSourceList sources={items} /> : undefined,
      explanation: statusKey ? t(statusKey, { defaultValue: defaultChat[statusKey] }) : undefined,
      icon:
        kind === 'selected'
          ? ListChecks
          : kind === 'graph'
            ? GitFork
            : kind === 'hybrid'
              ? Layers2
              : Search,
      label: t(stepKey, { defaultValue: defaultChat[stepKey] }),
    });
  }
  if (!processingSteps?.some(({ kind }) => kind === 'selected'))
    steps.push({
      explanation: status === 'skipped' ? decisionExplanation : undefined,
      icon: status === 'skipped' ? ListChecks : Search,
      label: t(`publicLawSearch.${status}`),
      showSources: status === 'found',
    });
  if (webDecision) {
    steps.push({
      explanation: webDecision.explanation,
      icon: ListChecks,
      label: t(webDecision.selected ? 'publicLawSearch.webSelected' : 'publicLawSearch.webSkipped'),
    });
  }
  const uniqueArticles = new Map<string, PublicLawReference>();
  for (const reference of references ?? []) {
    const key = JSON.stringify([reference.documentId, reference.articlePath]);
    if (!uniqueArticles.has(key)) {
      uniqueArticles.set(key, { ...reference, hierarchyPath: undefined });
    }
  }
  const articles = [...uniqueArticles.values()].slice(0, 3);

  return (
    <Flexbox gap={4} role="status">
      {steps.map(({ details, explanation, icon, label, showSources }) => (
        <Flexbox
          horizontal
          align="flex-start"
          gap={6}
          key={label}
          style={STEP_TRIGGER_STYLES[density].trigger}
        >
          <StepStatusBox>
            <Icon color={cssVar.colorTextSecondary} icon={icon} />
          </StepStatusBox>
          <Flexbox className={stylex.props(styles.stepBody).className} gap={2}>
            <Text type="secondary">{label}</Text>
            {explanation && (
              <span {...stylex.props(styles.decisionExplanation)}>{explanation}</span>
            )}
            {details}
            {showSources &&
              (articles.length
                ? articles.map((reference) => (
                    <PublicLawDocumentLink key={reference.number} reference={reference}>
                      {publicLawReferenceLabel(reference)}
                    </PublicLawDocumentLink>
                  ))
                : sources?.slice(0, 3).map(({ documentId, title }) => (
                    <Link
                      key={documentId}
                      {...stylex.props(styles.sourceLink)}
                      to={publicDocumentPath(documentId)}
                    >
                      {title}
                    </Link>
                  )))}
          </Flexbox>
        </Flexbox>
      ))}
      {webActivity && <WebConsentStep activity={webActivity} />}
    </Flexbox>
  );
};

const VISIBLE_PROCESSING_SOURCES = 5;

type ProcessingSource = (
  | Pick<PublicLawReference, 'articlePath' | 'documentId' | 'hierarchyPath' | 'identity' | 'title'>
  | PublicLawReference
) & { target?: { documentId: string; label: string; relationLabel: string } };

const ProcessingSourceList = ({ sources }: { sources: ProcessingSource[] }) => {
  const { t } = useTranslation('chat');
  const [showAll, setShowAll] = useState(false);
  const labels = new Map<
    string,
    { label: string; relations: Set<string>; source: ProcessingSource }
  >();
  for (const source of sources) {
    const label = publicLawProcessingLabel(source);
    const key = JSON.stringify([source.documentId, label, source.target?.documentId]);
    const entry = labels.get(key) ?? { label, relations: new Set<string>(), source };
    if (source.target?.relationLabel) entry.relations.add(source.target.relationLabel);
    labels.set(key, entry);
  }
  const remaining = labels.size - VISIBLE_PROCESSING_SOURCES;
  const toggleLabel = showAll
    ? t('publicLawSearch.showFewerChunks', {
        defaultValue: defaultChat['publicLawSearch.showFewerChunks'],
      })
    : t('publicLawSearch.showMoreChunks', {
        count: remaining,
        defaultValue: defaultChat['publicLawSearch.showMoreChunks'],
      });

  return (
    <ul {...stylex.props(styles.processingList)}>
      {[...labels]
        .slice(0, showAll ? labels.size : VISIBLE_PROCESSING_SOURCES)
        .map(([key, { label, relations, source }]) => (
          <li
            key={key}
            {...stylex.props(styles.processingItem, source.target && styles.processingRelation)}
          >
            {'number' in source ? (
              <PublicLawDocumentLink processing reference={source}>
                {label}
              </PublicLawDocumentLink>
            ) : (
              <Link
                {...stylex.props(styles.processingLink)}
                title={source.title}
                to={publicDocumentPath(source.documentId)}
              >
                {label}
              </Link>
            )}
            {source.target && (
              <>
                <span
                  aria-label={[...relations].join(' · ')}
                  role="img"
                  title={[...relations].join(' · ')}
                >
                  <Icon color={cssVar.colorTextSecondary} icon={ArrowRight} size={12} />
                </span>
                <Link
                  {...stylex.props(styles.processingLink)}
                  to={publicDocumentPath(source.target.documentId)}
                >
                  {source.target.label}
                </Link>
              </>
            )}
          </li>
        ))}
      {remaining > 0 && (
        <li>
          <Button
            aria-expanded={showAll}
            aria-label={toggleLabel}
            size="small"
            type="text"
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? toggleLabel : `+${remaining}`}
          </Button>
        </li>
      )}
    </ul>
  );
};

const WebConsentStep = ({ activity }: { activity: WebSearchActivity }) => {
  const { t } = useTranslation('chat');
  const { density } = useDensity();
  const [revocation, setRevocation] = useState<'idle' | 'pending' | 'revoked' | 'failed'>('idle');
  const scope = activity.scope;

  return (
    <Flexbox horizontal align="flex-start" gap={6} style={STEP_TRIGGER_STYLES[density].trigger}>
      <StepStatusBox>
        <Icon color={cssVar.colorTextSecondary} icon={Search} />
      </StepStatusBox>
      <Flexbox gap={2}>
        <Text type="secondary">{t(`webSearchConsent.activity.${activity.status}`)}</Text>
        <Text type="secondary">{t(`webSearchConsent.choice.${activity.choice}`)}</Text>
        <span {...stylex.props(styles.decisionExplanation)}>
          {activity.reason || t('webSearchConsent.reason')}
        </span>
        {activity.status !== 'declined' && (
          <span {...stylex.props(styles.decisionExplanation)}>
            {t('webSearchConsent.query', { query: activity.query })}
          </span>
        )}
        {activity.sources.map(({ title, url }) => (
          <a
            key={url}
            {...stylex.props(styles.sourceLink)}
            href={url}
            rel="noreferrer"
            target="_blank"
          >
            {title}
          </a>
        ))}
        {scope && revocation !== 'revoked' && (
          <Button
            loading={revocation === 'pending'}
            size="small"
            style={{ alignSelf: 'flex-start' }}
            type="text"
            onClick={async () => {
              setRevocation('pending');
              const revoked = await revokeWebSearchConsent(scope).catch(() => false);
              setRevocation(revoked ? 'revoked' : 'failed');
            }}
          >
            {t('webSearchConsent.revoke')}
          </Button>
        )}
        {(revocation === 'revoked' || revocation === 'failed') && (
          <Text type="secondary">{t(`webSearchConsent.${revocation}`)}</Text>
        )}
      </Flexbox>
    </Flexbox>
  );
};

const PublicLawDocumentLink = ({
  children,
  processing,
  reference,
}: {
  children: string;
  processing?: boolean;
  reference: PublicLawReference;
}) => {
  const { articlePath, documentId, documentUpdatedAt, hierarchyPath } = reference;
  legalDocumentActions.useFetchDetail(
    (articlePath || (hierarchyPath && hierarchyPath.length > 1)) && documentUpdatedAt
      ? documentId
      : undefined,
  );
  const document = useLegalDocumentStore(legalDocumentSelectors.detail(documentId));
  const article = document && resolveReferenceArticle(document, reference);
  const href = publicDocumentPath(documentId) + (article ? `#${legalSectionId(article.path)}` : '');
  return (
    <Link
      {...stylex.props(processing ? styles.processingLink : styles.sourceLink)}
      title={processing ? reference.title : undefined}
      to={href}
    >
      {children}
    </Link>
  );
};

const PublicLawExcerpt = ({ reference }: { reference: PublicLawReference }) => {
  const { t } = useTranslation('chat');
  return (
    <>
      {reference.excerpts.map((excerpt) => (
        <AnswerReferenceExcerpt key={excerpt}>{excerpt}</AnswerReferenceExcerpt>
      ))}
      <PublicLawDocumentLink reference={reference}>
        {t('publicLawSearch.openDocument')}
      </PublicLawDocumentLink>
    </>
  );
};

const PublicLawReferenceList = ({
  cited,
  messageId,
  references,
}: {
  cited: Set<number>;
  messageId: string;
  references: PublicLawReference[];
}) => {
  return (
    <AnswerReferenceList>
      {references.map((reference) => {
        const isCited = cited.has(reference.number);
        return (
          <AnswerReference
            id={isCited ? publicLawReferenceId(messageId, reference.number) : undefined}
            key={reference.number}
            number={isCited ? reference.number : undefined}
            title={publicLawReferenceLabel(reference)}
          >
            <PublicLawExcerpt reference={reference} />
          </AnswerReference>
        );
      })}
    </AnswerReferenceList>
  );
};

interface AnswerSourcesProps {
  content: string;
  hasWebCitations: boolean;
  messageId: string;
  publicLaw?: PublicLawSearch;
  retrievedOnly?: boolean;
  web?: WebReferenceResult;
}

export const AnswerSources = ({
  content,
  hasWebCitations,
  messageId,
  publicLaw,
  retrievedOnly,
  web,
}: AnswerSourcesProps) => {
  const { t } = useTranslation('chat');
  const [expanded, setExpanded] = useState(false);
  const showAll = retrievedOnly || expanded;
  const { references, sources } = useMemo(
    () => (publicLaw ? selectCitedPublicLawSources(content, publicLaw, !hasWebCitations) : {}),
    [content, hasWebCitations, publicLaw],
  );
  const lawReferences = publicLaw?.references ?? [];
  const lawDocuments = publicLaw?.sources ?? [];
  const webSources = web?.sources ?? [];
  const webReferences = web?.references ?? [];
  if (!lawReferences.length && !lawDocuments.length && !webSources.length)
    return !retrievedOnly && publicLaw?.status === 'failed' ? (
      <Text type="secondary">{t('publicLawSearch.unverified')}</Text>
    ) : null;

  const visibleLawReferences = showAll ? lawReferences : (references ?? []);
  const webRows = webReferences.map((reference) => (
    <WebReferenceRow
      key={webReferenceId(messageId, reference.number, reference.url)}
      messageId={messageId}
      reference={reference}
      showDomain={showAll}
    />
  ));
  const legacySources = showAll ? lawDocuments : sources;
  const legacy = !lawReferences.length && !!legacySources?.length && (
    <>
      {showAll && (
        <Text type="secondary">
          {t('publicLawSearch.retrievedDocuments', { count: legacySources.length })}
        </Text>
      )}
      <ol {...stylex.props(styles.list)}>
        {legacySources.map(({ documentId, identity, title }) => (
          <li {...stylex.props(styles.entry)} key={documentId}>
            <Link to={publicDocumentPath(documentId)}>{title}</Link>
            {identity && identity !== title && (
              <span {...stylex.props(styles.detail)}> · {identity}</span>
            )}
          </li>
        ))}
      </ol>
    </>
  );
  const citedUrls = new Set(webReferences.map(({ url }) => url));
  const hasCitationRows = visibleLawReferences.length > 0 || webRows.length > 0;
  return (
    <AnswerReferenceSection
      heading={retrievedOnly ? t('publicLawSearch.retrievedSources') : undefined}
      showAll={showAll}
      onShowAllChange={retrievedOnly ? undefined : setExpanded}
    >
      {visibleLawReferences.length > 0 && (
        <>
          {/* {showAll && (
            <Text type="secondary">
              {t('publicLawSearch.retrievedChunks', {
                count: lawReferences.reduce((total, { excerpts }) => total + excerpts.length, 0),
              })}
            </Text>
          )} */}
          <PublicLawReferenceList
            cited={new Set(references?.map(({ number }) => number))}
            messageId={messageId}
            references={visibleLawReferences}
          />
        </>
      )}
      {(showAll ? webSources.length > 0 : webRows.length > 0) && (
        <AnswerReferenceList
          heading={showAll ? `${t('search.retrievedSources')} (${webSources.length})` : undefined}
        >
          {webRows}
          {showAll &&
            webSources
              .filter(({ url }) => !citedUrls.has(url))
              .map((source) => (
                <WebReferenceRow
                  showDomain
                  key={source.url}
                  messageId={messageId}
                  reference={source}
                />
              ))}
        </AnswerReferenceList>
      )}
      {!showAll && !hasCitationRows && !legacy && (
        <Text type="secondary">{t('publicLawSearch.noCitations')}</Text>
      )}
      {legacy}
    </AnswerReferenceSection>
  );
};
