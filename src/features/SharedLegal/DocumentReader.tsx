import { Button, Drawer, Flexbox, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useSize } from 'ahooks';
import { ArrowLeftIcon, ListTreeIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { NavHeader } from '@/features/NavHeader';
import { SHARED_LEGAL_PATH } from '@/features/ResourceHome/paths';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import type { SharedLegalDocument } from '@/types/legalDocument';

import { documentReaderStyles as styles, READER_TOC_DRAWER_WIDTH } from './documentReaderStyles';
import { DocumentToc } from './DocumentToc';
import { LegalText } from './LegalText';
import { legalToc } from './toc';

export const LEGAL_SCROLL_ID = 'shared-legal-scroll';

export const DocumentReader = ({ document }: { document: SharedLegalDocument }) => {
  const { t } = useTranslation('file');
  const mobile = useIsMobileWeb();
  const contentRef = useRef<HTMLDivElement>(null);
  const width = useSize(contentRef)?.width;
  const useDrawer = mobile || (!!width && width <= READER_TOC_DRAWER_WIDTH);
  const [tocOpen, setTocOpen] = useState(false);
  const items = legalToc(document.body.sections);
  const hasToc = items.length > 0;
  const tocTitle = t('sharedLegal.toc');
  return (
    <Flexbox flex={1} style={{ minHeight: 0 }}>
      <NavHeader
        left={<BackToCatalogue label={t('sharedLegal.back')} />}
        style={{ borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}` }}
        right={
          useDrawer &&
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
    <WorkspaceLink to={`${SHARED_LEGAL_PATH}${search}`} {...stylex.props(styles.back)}>
      <Icon aria-hidden icon={ArrowLeftIcon} size={18} />
      {label}
    </WorkspaceLink>
  );
};
