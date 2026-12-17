import { legalDocumentMarkdown } from '@lobechat/utils/legalDocument';
import { ActionIcon, copyToClipboard, DropdownMenu, Flexbox, toast } from '@lobehub/ui';
import { DownloadIcon, EllipsisIcon, HashIcon, LinkIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { legalDocumentActions } from '@/store/legalDocument/action';
import type { SharedLegalDocument, SharedLegalDocumentSummary } from '@/types/legalDocument';
import { exportMarkdownFile } from '@/utils/exportTextFile';
import { sanitizeFileName } from '@/utils/sanitizeFileName';

export const PublicDocumentActions = ({
  children,
  document,
  path,
}: {
  children?: ReactNode;
  document: SharedLegalDocumentSummary | SharedLegalDocument;
  path: string;
}) => {
  const { t } = useTranslation(['file', 'common', 'components', 'fileShare']);
  const [downloading, setDownloading] = useState(false);
  const identity = document.identity.trim();
  const actionsLabel = t('libraries.actionsFor', { name: identity || document.title });
  const downloadLabel = t('sharedLegal.downloadMarkdown');

  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const { applied, data } =
        'body' in document
          ? { applied: true, data: document }
          : await legalDocumentActions.fetchDetail(document.id);
      if (!applied || !data) throw new Error('Public document unavailable');
      await exportMarkdownFile(
        [`# ${data.title}`, legalDocumentMarkdown(data.body), data.sourceUrl]
          .filter(Boolean)
          .join('\n\n'),
        sanitizeFileName(identity || document.id, 'document'),
      );
    } catch {
      toast.error(t('FileManager.actions.downloadError', { ns: 'components' }));
    } finally {
      setDownloading(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await copyToClipboard(text);
      toast.success(t('copySuccess', { ns: 'common' }));
    } catch {
      toast.error(t('operationFailed', { ns: 'common' }));
    }
  };

  return (
    <Flexbox horizontal align="center" gap={2}>
      {children}
      <ActionIcon
        aria-label={downloadLabel}
        disabled={downloading}
        icon={DownloadIcon}
        loading={downloading}
        size="small"
        title={downloadLabel}
        onClick={download}
      />
      <DropdownMenu
        placement="bottomLeft"
        items={[
          {
            icon: LinkIcon,
            key: 'copy-link',
            label: t('popover.copyLink', { ns: 'fileShare' }),
            onClick: () => copy(new URL(path, window.location.origin).href),
          },
          ...(identity
            ? [
                {
                  icon: HashIcon,
                  key: 'copy-number',
                  label: t('sharedLegal.copyDocumentNumber'),
                  onClick: () => copy(identity),
                },
              ]
            : []),
        ]}
      >
        <ActionIcon
          aria-label={actionsLabel}
          icon={EllipsisIcon}
          size="small"
          title={actionsLabel}
        />
      </DropdownMenu>
    </Flexbox>
  );
};
