import type { PublicLawReference, PublicLawSearch, WebSearchActivity } from '@lobechat/types';
import { Button, Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ListChecks, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { revokeWebSearchConsent } from '@/features/Conversation/webSearchConsent/request';
import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { legalSectionId } from '@/features/SharedLegal/toc';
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

export const PublicLawSearchStatus = ({
  search: { decisionExplanation, references, sources, status, webActivity, webDecision },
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
      {steps.map(({ explanation, icon, label }) => (
        <Flexbox
          horizontal
          align={explanation ? 'flex-start' : 'flex-start'}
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
            {status === 'found' &&
              icon === Search &&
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
