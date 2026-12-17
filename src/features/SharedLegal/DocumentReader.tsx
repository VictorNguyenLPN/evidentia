import { Button, Drawer, Flexbox, Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useSize } from 'ahooks';
import { ListTreeIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { LibraryItemHeader } from '@/features/ResourceLibraries/LibraryItemHeader';
import { publicDocumentPath } from '@/features/ResourceLibraries/paths';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import type { SharedLegalDocument } from '@/types/legalDocument';

import { BackToCatalogue } from './BackToCatalogue';
import { documentReaderStyles as styles, READER_TOC_DRAWER_WIDTH } from './documentReaderStyles';
import { DocumentToc } from './DocumentToc';
import { LegalText } from './LegalText';
import { PublicDocumentActions } from './PublicDocumentActions';
import { legalToc } from './toc';

export const LEGAL_SCROLL_ID = 'shared-legal-scroll';

export const DocumentReader = ({ document }: { document: SharedLegalDocument }) => {
  const { t } = useTranslation('file');
  const mobile = useIsMobileWeb();
  const contentRef = useRef<HTMLDivElement>(null);
  const { hash, pathname } = useLocation();
  useLayoutEffect(() => {
    if (!/^#legal-(preamble|section-\d+(?:-\d+)*)$/.test(hash)) return;
    contentRef.current?.querySelector(hash)?.scrollIntoView?.({ block: 'start' });
  }, [document.body, hash]);
  const width = useSize(contentRef)?.width;
  const useDrawer = mobile || (!!width && width <= READER_TOC_DRAWER_WIDTH);
  const [tocOpen, setTocOpen] = useState(false);
  const items = legalToc(document.body.sections);
  const hasToc = items.length > 0;
  const tocTitle = t('sharedLegal.toc');
  const headerTitle = document.identity.trim() || t('sharedLegal.unknown');
  return (
    <Flexbox flex={1} style={{ minHeight: 0 }}>
      <LibraryItemHeader
        title={headerTitle}
        updatedAt={document.updatedAt}
        favorite={{
          path: publicDocumentPath(document.id),
          targetId: document.id,
          title: headerTitle,
          type: 'legalDocument',
        }}
        right={
          <Flexbox horizontal align="center" gap={4}>
            <PublicDocumentActions document={document} path={pathname} />
            {/* <BackToCatalogue /> */}
          </Flexbox>
        }
      />
      {useDrawer && hasToc && (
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
      <div ref={contentRef} {...stylex.props(styles.container)}>
        <div {...stylex.props(styles.layout, !useDrawer && hasToc && styles.withToc)}>
          {!useDrawer && hasToc && (
            <aside {...stylex.props(styles.toc)}>
              <DocumentToc alignWithHeader items={items} scrollId={LEGAL_SCROLL_ID} />
            </aside>
          )}
          <div {...stylex.props(styles.scroll)} id={LEGAL_SCROLL_ID}>
            <div {...stylex.props(styles.content)}>
              {useDrawer && hasToc && (
                <Flexbox horizontal justify="flex-end">
                  <Button
                    aria-expanded={tocOpen}
                    aria-haspopup="dialog"
                    icon={ListTreeIcon}
                    size="small"
                    variant="ghost"
                    onClick={() => setTocOpen(true)}
                  >
                    {tocTitle}
                  </Button>
                </Flexbox>
              )}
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
                {document.body.preamble.length || document.body.sections.length ? (
                  <LegalText body={document.body} />
                ) : (
                  <Text type="secondary">{t('sharedLegal.metadataOnly')}</Text>
                )}
              </article>
            </div>
          </div>
        </div>
      </div>
    </Flexbox>
  );
};
