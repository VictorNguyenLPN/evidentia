import { Button, Drawer, Flexbox, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { ArrowLeftIcon, ListTreeIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { NavHeader } from '@/features/NavHeader';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { densityTokens } from '@/styles/density.stylex';
import type { SharedLegalDocument } from '@/types/legalDocument';

import { DocumentToc } from './DocumentToc';
import { LegalText } from './LegalText';
import { legalToc } from './toc';

export const LEGAL_SCROLL_ID = 'shared-legal-scroll';

const styles = stylex.create({
  back: {
    alignItems: 'center',
    borderRadius: cssVar.borderRadiusSM,
    color: cssVar.colorTextSecondary,
    display: 'inline-flex',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  container: { containerType: 'inline-size', height: '100%', minHeight: 0, flex: '1' },
  layout: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateRows: 'minmax(0, 1fr)',
    height: '100%',
    minHeight: 0,
  },
  withToc: {
    gridTemplateColumns: {
      'default': '280px minmax(0, 1fr)',
      '@container (max-width: 800px)': 'minmax(0, 1fr)',
    },
    gridTemplateRows: {
      'default': 'minmax(0, 1fr)',
      '@container (max-width: 800px)': 'auto minmax(0, 1fr)',
    },
  },
  scroll: { minWidth: 0, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' },
  content: {
    boxSizing: 'border-box',
    maxWidth: 960,
    width: '100%',
    marginInline: 'auto',
    padding: { default: 32, [media.md]: 16 },
  },
  article: {
    minWidth: 0,
    color: cssVar.colorText,
    backgroundColor: cssVar.colorBgContainer,
  },
  title: {
    fontSize: { default: 24, [media.md]: 20 },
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
    paddingBlockStart: 12,
    paddingBlockEnd: { 'default': 12, ':last-child': 0 },
    borderBlockEndWidth: { 'default': 1, ':last-child': 0 },
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: cssVar.colorBorderSecondary,
  },
  metadataStatus: {
    paddingBlockEnd: { 'default': 0, '@container (max-width: 640px)': 12 },
    borderBlockEndWidth: { 'default': 0, '@container (max-width: 640px)': 1 },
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
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    minWidth: 0,
    maxHeight: { 'default': null, '@container (max-width: 800px)': 'min(35dvh, 260px)' },
    borderInlineEndWidth: { 'default': 1, '@container (max-width: 800px)': 0 },
    borderInlineEndStyle: 'solid',
    borderInlineEndColor: cssVar.colorBorderSecondary,
    borderBlockEndWidth: { 'default': 0, '@container (max-width: 800px)': 1 },
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: cssVar.colorBorderSecondary,
  },
});

export const DocumentReader = ({ document }: { document: SharedLegalDocument }) => {
  const { t } = useTranslation('file');
  const mobile = useIsMobileWeb();
  const [tocOpen, setTocOpen] = useState(false);
  const items = legalToc(document.body.sections);
  const hasToc = items.length > 0;
  const tocTitle = t('sharedLegal.toc');
  return (
    <Flexbox flex={1} style={{ minHeight: 0 }}>
      {mobile && (
        <NavHeader
          left={<BackToCatalogue label={t('sharedLegal.back')} />}
          style={{ borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}` }}
          right={
            hasToc && (
              <Button
                aria-expanded={tocOpen}
                aria-haspopup="dialog"
                icon={ListTreeIcon}
                type="text"
                onClick={() => setTocOpen(true)}
              >
                {tocTitle}
              </Button>
            )
          }
        />
      )}
      {mobile && hasToc && (
        <Drawer
          open={tocOpen}
          styles={{ bodyContent: { height: '100%', padding: 0 } }}
          title={tocTitle}
          width={'100%'}
          onClose={() => setTocOpen(false)}
        >
          <DocumentToc
            items={items}
            scrollId={LEGAL_SCROLL_ID}
            onSelect={() => setTocOpen(false)}
          />
        </Drawer>
      )}
      <div {...stylex.props(styles.container)}>
        <div {...stylex.props(styles.layout, !mobile && hasToc && styles.withToc)}>
          {!mobile && hasToc && (
            <aside {...stylex.props(styles.toc)}>
              <DocumentToc items={items} scrollId={LEGAL_SCROLL_ID} />
            </aside>
          )}
          <div {...stylex.props(styles.scroll)} id={LEGAL_SCROLL_ID}>
            <div {...stylex.props(styles.content)}>
              <article {...stylex.props(styles.article)}>
                <h1 {...stylex.props(styles.title)}>{document.title}</h1>
                <dl {...stylex.props(styles.metadata)}>
                  {[
                    {
                      key: 'identity',
                      label: t('sharedLegal.identity'),
                      children: document.identity,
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
                        key === 'status' && styles.metadataStatus,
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
            </div>
          </div>
        </div>
      </div>
    </Flexbox>
  );
};

const BackToCatalogue = ({ label }: { label: string }) => {
  const { search } = useLocation();
  return (
    <WorkspaceLink aria-label={label} to={`/resource/laws${search}`} {...stylex.props(styles.back)}>
      <Icon icon={ArrowLeftIcon} size={20} />
    </WorkspaceLink>
  );
};
