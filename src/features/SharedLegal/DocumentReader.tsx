import { Anchor, Button, Descriptions } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { ArrowLeftIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { densityTokens } from '@/styles/density.stylex';
import type { SharedLegalDocument } from '@/types/legalDocument';

import { LegalText } from './LegalText';
import { legalToc } from './toc';
import anchorStyles from './toc.module.css';

export const LEGAL_SCROLL_ID = 'shared-legal-scroll';

const styles = stylex.create({
  container: { containerType: 'inline-size' },
  layout: {
    boxSizing: 'border-box',
    display: 'grid',
    gridTemplateColumns: {
      'default': 'minmax(0, 1fr) 320px',
      '@container (max-width: 960px)': 'minmax(0, 1fr)',
    },
    alignItems: 'start',
    gap: densityTokens['--lobe-density-section-gap'],
    maxWidth: 1280,
    width: '100%',
    marginInline: 'auto',
    paddingBlock: 24,
    paddingInline: { default: 32, [media.md]: densityTokens['--lobe-density-section-gap'] },
  },
  singleColumn: { gridTemplateColumns: 'minmax(0, 1fr)' },
  back: { gridColumnEnd: '-1', gridColumnStart: '1' },
  article: { minWidth: 0, color: cssVar.colorText },
  title: {
    fontSize: 24,
    fontWeight: 600,
    lineHeight: 1.5,
    marginBlockStart: 0,
    marginBlockEnd: 24,
    textAlign: 'center',
  },
  metadata: { marginBlockEnd: 28 },
  toc: {
    position: { 'default': 'sticky', '@container (max-width: 960px)': 'static' },
    top: 24,
    gridRow: { 'default': 'auto', '@container (max-width: 960px)': '2' },
    minWidth: 0,
    maxHeight: { 'default': 'calc(100dvh - 128px)', '@container (max-width: 960px)': 240 },
    overflowY: 'auto',
    borderInlineStartWidth: { 'default': 1, '@container (max-width: 960px)': 0 },
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: cssVar.colorBorderSecondary,
    paddingInlineStart: { 'default': 16, '@container (max-width: 960px)': 0 },
  },
  tocTitle: {
    fontSize: 14,
    fontWeight: 600,
    marginBlockStart: 0,
    marginBlockEnd: 12,
    color: cssVar.colorText,
  },
});

export const DocumentReader = ({
  document,
  onBack,
}: {
  document: SharedLegalDocument;
  onBack: () => void;
}) => {
  const { t } = useTranslation('file');
  const items = legalToc(document.body.sections);
  return (
    <div {...stylex.props(styles.container)}>
      <div {...stylex.props(styles.layout, items.length === 0 && styles.singleColumn)}>
        <div {...stylex.props(styles.back)}>
          <Button icon={ArrowLeftIcon} size={'small'} type={'text'} onClick={onBack}>
            {t('sharedLegal.back')}
          </Button>
        </div>
        <article {...stylex.props(styles.article)}>
          <h1 {...stylex.props(styles.title)}>{document.title}</h1>
          <div {...stylex.props(styles.metadata)}>
            <Descriptions
              colon={false}
              column={2}
              variant={'a2ui'}
              items={[
                { key: 'identity', label: t('sharedLegal.identity'), children: document.identity },
                {
                  key: 'status',
                  label: t('sharedLegal.status'),
                  children: document.effectStatus ?? '—',
                },
                {
                  key: 'issueDate',
                  label: t('sharedLegal.issueDate'),
                  children: document.issueDate ?? '—',
                },
                {
                  key: 'effectDate',
                  label: t('sharedLegal.effectDate'),
                  children: document.effectDate ?? '—',
                },
                {
                  key: 'source',
                  label: t('sharedLegal.sourceLabel'),
                  span: 2,
                  children: (
                    <a href={document.sourceUrl} rel={'noreferrer'} target={'_blank'}>
                      {t('sharedLegal.source')}
                    </a>
                  ),
                },
              ]}
            />
          </div>
          <LegalText body={document.body} />
        </article>
        {items.length > 0 && (
          <aside {...stylex.props(styles.toc)}>
            <h2 {...stylex.props(styles.tocTitle)}>{t('sharedLegal.toc')}</h2>
            <Anchor
              aria-label={t('sharedLegal.toc')}
              className={anchorStyles.anchor}
              getContainer={() => window.document.getElementById(LEGAL_SCROLL_ID)}
              items={items}
              offset={24}
            />
          </aside>
        )}
      </div>
    </div>
  );
};
