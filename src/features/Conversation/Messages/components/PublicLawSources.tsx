import type { PublicLawReference, PublicLawSearch } from '@lobechat/types';
import { Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ListChecks, Search } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { LegalText } from '@/features/SharedLegal/LegalText';
import { legalSectionId } from '@/features/SharedLegal/toc';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import { useDensity } from '@/styles/density';

import { StepStatusBox } from '../../components/StepStatusBox';
import { STEP_TRIGGER_STYLES } from '../../components/stepTriggerStyles';
import { AnswerReference, AnswerReferenceExcerpt, AnswerReferenceSection } from './AnswerReference';
import { selectCitedPublicLawSources } from './publicLawCitation';
import { publicLawReferenceId, resolveReferenceArticle } from './publicLawReference';
import {
  webReferenceId,
  type WebReferenceResult,
  WebReferenceRow,
  WebResultsFallback,
} from './WebReferences';

const styles = stylex.create({
  list: { margin: 0, paddingInlineStart: 22 },
  entry: { marginBlockStart: 4 },
  detail: { color: cssVar.colorTextSecondary },
  decisionExplanation: { color: cssVar.colorTextSecondary, overflowWrap: 'anywhere' },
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

const PublicLawExcerpt = ({ reference }: { reference: PublicLawReference }) => {
  const { t } = useTranslation('chat');
  const { articlePath, documentId, documentUpdatedAt, excerpts } = reference;
  legalDocumentActions.useFetchDetail(articlePath && documentUpdatedAt ? documentId : undefined);
  const document = useLegalDocumentStore(legalDocumentSelectors.detail(documentId));
  const article = document && resolveReferenceArticle(document, reference);
  const href = publicDocumentPath(documentId) + (article ? `#${legalSectionId(article.path)}` : '');
  return (
    <>
      {article ? (
        <LegalText
          body={{ preamble: [], sections: [article.section] }}
          showAnchors={false}
          variant="reference"
        />
      ) : (
        excerpts.map((excerpt) => (
          <AnswerReferenceExcerpt key={excerpt}>{excerpt}</AnswerReferenceExcerpt>
        ))
      )}
      <Link to={href}>{t('publicLawSearch.openDocument')}</Link>
    </>
  );
};

interface AnswerSourcesProps {
  content: string;
  hasWebCitations: boolean;
  messageId: string;
  publicLaw?: PublicLawSearch;
  web?: WebReferenceResult;
}

export const AnswerSources = ({
  content,
  hasWebCitations,
  messageId,
  publicLaw,
  web,
}: AnswerSourcesProps) => {
  const { references, sources } = useMemo(
    () => (publicLaw ? selectCitedPublicLawSources(content, publicLaw, !hasWebCitations) : {}),
    [content, hasWebCitations, publicLaw],
  );
  const webReferences = web?.references ?? [];
  const hasReferenceRows = !!references?.length || webReferences.length > 0;
  const legacy = !references?.length && !!sources?.length && (
    <ol {...stylex.props(styles.list)}>
      {sources.map(({ documentId, identity, title }) => (
        <li {...stylex.props(styles.entry)} key={documentId}>
          <Link to={publicDocumentPath(documentId)}>{title}</Link>
          {identity && identity !== title && (
            <span {...stylex.props(styles.detail)}> · {identity}</span>
          )}
        </li>
      ))}
    </ol>
  );
  return (
    <>
      {(hasReferenceRows || legacy) && (
        <AnswerReferenceSection legacy={legacy}>
          {hasReferenceRows && [
            ...(references ?? []).map((reference) => {
              const { number, title } = reference;
              const heading = reference.articlePath?.at(-1);
              return (
                <AnswerReference
                  accessibleTitle={heading}
                  id={publicLawReferenceId(messageId, number)}
                  key={publicLawReferenceId(messageId, number)}
                  number={number}
                  preview={reference.excerpts[0]}
                  title={heading ? `${heading} · ${title}` : title}
                >
                  <PublicLawExcerpt reference={reference} />
                </AnswerReference>
              );
            }),
            ...webReferences.map((reference) => (
              <WebReferenceRow
                key={webReferenceId(messageId, reference.number, reference.url)}
                messageId={messageId}
                reference={reference}
              />
            )),
          ]}
        </AnswerReferenceSection>
      )}
      {web && !webReferences.length && <WebResultsFallback sources={web.sources} />}
    </>
  );
};
