import { Anchor, Button } from '@lobehub/ui';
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
  article: {
    minWidth: 0,
    color: cssVar.colorText,
    backgroundColor: cssVar.colorBgContainer,
    padding: { default: 32, [media.md]: densityTokens['--lobe-density-card-padding'] },
  },
  title: {
    fontSize: 24,
    fontWeight: 600,
    lineHeight: 1.5,
    marginBlockStart: 0,
    marginBlockEnd: 24,
    textAlign: 'center',
  },
  metadata: {
    padding: densityTokens['--lobe-density-card-padding'],
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: cssVar.borderRadiusLG,
    display: 'grid',
    gridTemplateColumns: {
      'default': 'repeat(2, minmax(0, 1fr))',
      '@container (max-width: 640px)': 'minmax(0, 1fr)',
    },
    columnGap: 24,
    margin: 0,
    marginBlockEnd: 28,
  },
  metadataItem: {
    minWidth: 0,
    paddingBlock: 12,
    borderBlockEndWidth: 1,
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: cssVar.colorBorderSecondary,
  },
  metadataIdentity: {
    gridColumnEnd: '-1',
    gridColumnStart: '1',
    paddingBlockStart: 0,
    paddingBlockEnd: 16,
  },
  metadataLabel: {
    color: cssVar.colorTextSecondary,
    fontSize: 12,
    lineHeight: 1.5,
    marginBlockEnd: 4,
  },
  metadataValue: {
    margin: 0,
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 500,
    lineHeight: 1.6,
    overflowWrap: 'anywhere',
  },
  metadataNumber: { fontSize: 20, fontWeight: 600 },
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
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 600,
    marginBlockStart: 0,
    marginBlockEnd: 12,
    color: cssVar.colorPrimaryText,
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
          <dl {...stylex.props(styles.metadata)}>
            {[
              { key: 'identity', label: t('sharedLegal.identity'), children: document.identity },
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
                key: 'status',
                label: t('sharedLegal.status'),
                children: document.effectStatus ?? '—',
              },
              {
                key: 'source',
                label: t('sharedLegal.sourceLabel'),
                children: (
                  <a href={document.sourceUrl} rel={'noreferrer'} target={'_blank'}>
                    {t('sharedLegal.source')}
                  </a>
                ),
              },
            ].map(({ key, label, children }) => (
              <div
                key={key}
                {...stylex.props(
                  styles.metadataItem,
                  key === 'identity' && styles.metadataIdentity,
                )}
              >
                <dt {...stylex.props(styles.metadataLabel)}>{label}</dt>
                <dd
                  {...stylex.props(
                    styles.metadataValue,
                    key === 'identity' && styles.metadataNumber,
                  )}
                >
                  {children}
                </dd>
              </div>
            ))}
          </dl>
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
