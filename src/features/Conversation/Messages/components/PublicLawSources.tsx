import type { PublicLawReference, PublicLawSearch, WebSearchActivity } from '@lobechat/types';
import { Button, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ArrowRight, GitFork, Layers2, ListChecks, Search } from 'lucide-react';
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

import { ActivityStep } from '../../components/ActivityStep';
import {
  AnswerReference,
  AnswerReferenceExcerpt,
  AnswerReferenceList,
  AnswerReferenceSection,
} from './AnswerReference';
import { selectCitedPublicLawSources } from './publicLawCitation';
import {
  getPublicLawDecisionKey,
  getPublicLawProcessingSteps,
  getRetrievalDocuments,
} from './publicLawProcessing';
import {
  publicLawReferenceId,
  publicLawReferenceLabel,
  resolveReferenceArticle,
} from './publicLawReference';
import {
  parseWebUrl,
  webReferenceId,
  type WebReferenceResult,
  WebReferenceRow,
} from './WebReferences';

const styles = stylex.create({
  list: { margin: 0, paddingInlineStart: 22 },
  entry: { marginBlockStart: 4 },
  detail: { color: cssVar.colorTextSecondary },
  stepDetail: {
    color: cssVar.colorTextSecondary,
    fontSize: '0.875em',
    overflowWrap: 'anywhere',
    paddingInlineStart: 23,
  },
  timeline: {
    borderInlineStartColor: cssVar.colorBorderSecondary,
    borderInlineStartStyle: 'solid',
    borderInlineStartWidth: 1,
    marginInlineStart: 7,
    paddingInlineStart: 14,
    minWidth: 0,
  },
  results: {
    listStyle: 'none',
    margin: 0,
    maxHeight: 320,
    overflowY: 'auto',
    padding: 0,
  },
  result: {
    borderBlockStartColor: cssVar.colorBorderSecondary,
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: { 'default': 0, ':not(:first-child)': 1 },
    marginBlockStart: { 'default': 0, ':not(:first-child)': 12 },
    paddingBlockStart: { 'default': 0, ':not(:first-child)': 12 },
  },
  documentPair: {
    alignItems: 'center',
    color: cssVar.colorText,
    display: 'flex',
    flexWrap: 'wrap',
    fontWeight: 500,
    gap: 6,
    lineHeight: 1.5,
  },
  resultLink: {
    color: 'inherit',
    textDecoration: { 'default': 'none', ':hover': 'underline', ':focus-visible': 'underline' },
  },
  resultSubtitle: { fontSize: '0.9em', marginBlockStart: 4 },
  resultList: {
    lineHeight: 1.65,
    margin: 0,
    maxHeight: 320,
    overflowY: 'auto',
    paddingInlineStart: 20,
  },
  resultTitle: { color: cssVar.colorText, fontWeight: 400, listStyleType: 'disc' },
  relationLabel: { color: cssVar.colorText, fontWeight: 500, marginBlockStart: 10 },
  provisions: { marginBlock: 4, paddingInlineStart: 20, lineHeight: 1.65 },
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

type Amendment = NonNullable<PublicLawSearch['amendmentLookup']>['changes'][number];

const AmendmentRelations = ({ changes }: { changes: Amendment[] }) => {
  const { t } = useTranslation('chat');
  const pairs = new Map<string, { change: Amendment; provisions: Map<string, string[]> }>();
  for (const change of changes) {
    const key = JSON.stringify([change.amendingDocument.documentId, change.affectedDocumentId]);
    const pair = pairs.get(key) ?? { change, provisions: new Map<string, string[]>() };
    const items = pair.provisions.get(change.relationLabel) ?? [];
    items.push(change.affectedProvision);
    pair.provisions.set(change.relationLabel, items);
    pairs.set(key, pair);
  }

  return (
    <ul {...stylex.props(styles.results)}>
      {Array.from(pairs, ([key, { change, provisions }]) => {
        const { amendingDocument, affectedIdentity } = change;
        return (
          <li key={key} {...stylex.props(styles.result)}>
            <div {...stylex.props(styles.documentPair)}>
              <span>{amendingDocument.identity || amendingDocument.title}</span>
              <Icon
                icon={ArrowRight}
                size={16}
                aria-label={t('publicLawSearch.amends', {
                  defaultValue: defaultChat['publicLawSearch.amends'],
                })}
              />
              <span>{affectedIdentity || change.affectedDocumentId}</span>
            </div>
            {amendingDocument.identity && (
              <div {...stylex.props(styles.resultSubtitle)}>{amendingDocument.title}</div>
            )}
            {Array.from(provisions, ([label, items]) => (
              <div key={label}>
                <div {...stylex.props(styles.relationLabel)}>{label}</div>
                <ul {...stylex.props(styles.provisions)}>
                  {items.map((provision) => (
                    <li key={provision}>{provision}</li>
                  ))}
                </ul>
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
};

export const PublicLawSearchStatus = ({ search }: { search: PublicLawSearch }) => {
  const { t } = useTranslation('chat');
  const { webActivity } = search;
  const steps = getPublicLawProcessingSteps(search).map((step) => {
    const { kind, status } = step;
    const failed = status === 'failed' || status === 'unavailable';
    if (kind === 'decision') {
      const detail = getPublicLawDecisionKey(search);
      return {
        detail:
          status === 'found'
            ? t(detail, { defaultValue: defaultChat[detail] })
            : t(`publicLawSearch.stepStatus.${status}`),
        explanation: [...new Set([search.decisionExplanation, search.webDecision?.explanation])]
          .filter(Boolean)
          .join(' '),
        failed,
        icon: ListChecks,
        label: t('publicLawSearch.decision'),
      };
    }
    if (kind === 'result') {
      return {
        detail: t(`publicLawSearch.${status}`),
        failed,
        icon: Search,
        label: t('publicLawSearch.result', { defaultValue: defaultChat['publicLawSearch.result'] }),
      };
    }

    const stepKey = `publicLawSearch.step.${kind}` as const;
    const icon = {
      attachment: ListChecks,
      bm25: Search,
      dense: Search,
      exact: Search,
      graph: GitFork,
      hybrid: Layers2,
      selected: ListChecks,
    }[kind];
    let detail: string;
    let content: ReactNode;
    if (kind === 'graph' && status === 'empty') {
      detail = t('publicLawSearch.noRelations', {
        defaultValue: defaultChat['publicLawSearch.noRelations'],
      });
    } else if (status !== 'found') {
      const key = `publicLawSearch.stepStatus.${status}` as const;
      detail = t(key, { defaultValue: defaultChat[key] });
    } else if (kind === 'graph' && search.amendmentLookup?.changes.length) {
      content = <AmendmentRelations changes={search.amendmentLookup.changes} />;
      detail = t('publicLawSearch.relations', {
        count: search.amendmentLookup.changes.length,
        defaultValue: defaultChat['publicLawSearch.relations'],
      });
    } else if (kind === 'selected' && search.references?.length) {
      detail = t('publicLawSearch.selectedCount', {
        count: search.references.filter((reference) => !reference.attachment).length,
        defaultValue: defaultChat['publicLawSearch.selectedCount'],
      });
    } else {
      const documents = getRetrievalDocuments(step, search);
      const count = step.count ?? step.candidates?.length;
      if (documents.length) {
        detail =
          kind === 'attachment'
            ? t('publicLawSearch.attachmentChunks', {
                count,
                defaultValue: defaultChat['publicLawSearch.attachmentChunks'],
              })
            : t('publicLawSearch.documentCount', {
                count: documents.length,
                defaultValue: defaultChat['publicLawSearch.documentCount'],
              });
        content = (
          <ul {...stylex.props(styles.resultList)}>
            {documents.map(({ documentId, title }) => (
              <li key={documentId} {...stylex.props(styles.resultTitle)}>
                {title}
              </li>
            ))}
          </ul>
        );
      } else if (count) {
        detail = t('publicLawSearch.matchCount', {
          count,
          defaultValue: defaultChat['publicLawSearch.matchCount'],
        });
      } else {
        detail = t('publicLawSearch.found');
      }
    }
    return {
      content,
      detail,
      failed,
      icon,
      label: t(stepKey, { defaultValue: defaultChat[stepKey] }),
    };
  });
  return (
    <div {...stylex.props(styles.timeline)} role="status">
      {steps.map(({ content, detail, explanation, failed, icon, label }) => (
        <div key={label}>
          <ActivityStep detail={detail} failed={failed} icon={icon} label={label}>
            {content}
          </ActivityStep>
          {explanation && <div {...stylex.props(styles.stepDetail)}>{explanation}</div>}
        </div>
      ))}
      {webActivity && <WebSearchStep activity={webActivity} />}
    </div>
  );
};

export const WebActivityResults = ({ sources }: { sources: WebSearchActivity['sources'] }) => (
  <ul {...stylex.props(styles.resultList)}>
    {sources.map(({ title, url }) => (
      <li key={url} {...stylex.props(styles.resultTitle)}>
        {parseWebUrl(url) ? (
          <a
            {...stylex.props(styles.resultLink)}
            href={url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {title}
          </a>
        ) : (
          title
        )}
      </li>
    ))}
  </ul>
);

const WebSearchStep = ({ activity }: { activity: WebSearchActivity }) => {
  const { t } = useTranslation('chat');
  const [revocation, setRevocation] = useState<'idle' | 'pending' | 'revoked' | 'failed'>('idle');
  const scope = activity.scope;
  const query = activity.status !== 'declined' ? activity.query.trim() : '';

  const detail =
    activity.status === 'found' && activity.sources.length
      ? t('publicLawSearch.webSources', {
          count: activity.sources.length,
          defaultValue: defaultChat['publicLawSearch.webSources'],
        })
      : t(`webSearchConsent.activity.${activity.status}`);
  if (!scope && !activity.sources.length) {
    return (
      <ActivityStep
        detail={detail}
        failed={activity.status === 'failed'}
        icon={Search}
        label={t('webSearchConsent.toolLabel')}
        query={query}
      />
    );
  }
  return (
    <ActivityStep
      detail={detail}
      failed={activity.status === 'failed'}
      icon={Search}
      label={t('webSearchConsent.toolLabel')}
      query={query}
    >
      {activity.sources.length > 0 && <WebActivityResults sources={activity.sources} />}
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
    </ActivityStep>
  );
};

const PublicLawDocumentLink = ({
  children,
  reference,
}: {
  children: string;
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
    <Link {...stylex.props(styles.sourceLink)} to={href}>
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
      {!reference.attachment && (
        <PublicLawDocumentLink reference={reference}>
          {t('publicLawSearch.openDocument')}
        </PublicLawDocumentLink>
      )}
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
  const { t } = useTranslation('chat');
  return (
    <AnswerReferenceList>
      {references.map((reference) => {
        const isCited = cited.has(reference.number);
        return (
          <AnswerReference
            id={isCited ? publicLawReferenceId(messageId, reference.number) : undefined}
            key={reference.number}
            number={isCited ? reference.number : undefined}
            title={
              reference.attachment
                ? t('publicLawSearch.attachmentReference', {
                    title: reference.title,
                    index: reference.attachment.index,
                    defaultValue: defaultChat['publicLawSearch.attachmentReference'],
                  })
                : publicLawReferenceLabel(reference)
            }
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
