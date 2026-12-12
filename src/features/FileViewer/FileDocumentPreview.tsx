import { Button, Flexbox, Text } from '@lobehub/ui';
import { DownloadIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { CircleLoading as Loading } from '@/components/Loading/CircleLoading';
import { FileNotFound } from '@/features/FileNotFound';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { useFileStore } from '@/store/file';
import { densityVars } from '@/styles/densityVars';
import type { FileListItem } from '@/types/files';
import { downloadFile } from '@/utils/client/downloadFile';
import { formatSize } from '@/utils/format';

import { FileViewer } from './index';

/** Reference to the original upload; null means the backing file has been deleted. */
interface FileDocumentPreviewProps {
  /** Original files-table id, not the document-tree id. */
  fileId?: string | null;
  loading?: ReactNode;
  /** Let a host move the loaded file name into its own header. */
  renderLayout?: (body: ReactNode, file?: FileListItem, loading?: boolean) => ReactNode;
}

/**
 * Show an agent document's original upload with file metadata and download access.
 *
 * Use when:
 * - A chat portal or document page displays a file-backed document.
 *
 * Expects:
 * - A files-table id; a missing or revoked file renders the not-found state.
 *
 * Returns:
 * - A read-only file preview, never an editable copy of document content.
 */
export const FileDocumentPreview = ({
  fileId,
  loading,
  renderLayout,
}: FileDocumentPreviewProps) => {
  const { t } = useTranslation('common');
  const useFetchKnowledgeItem = useFileStore((s) => s.useFetchKnowledgeItem);
  const { data, error, isLoading, mutate } = useFetchKnowledgeItem(fileId ?? undefined);

  const wrap = (body: ReactNode, file?: FileListItem) =>
    renderLayout ? renderLayout(body, file, isLoading) : body;

  if (isLoading) return wrap(loading ?? <Loading />);
  if (error) {
    const { retryable, status } = normalizeAsyncError(error);
    if (status === 404) return wrap(<FileNotFound />);
    if (!data || !retryable)
      return wrap(<AsyncError error={error} variant={'block'} onRetry={mutate} />);
  }
  if (!data) return wrap(<FileNotFound />);

  const { name, size, url } = data;
  return wrap(
    <Flexbox flex={1} height={'100%'} style={{ minHeight: 0 }}>
      {!!error && <AsyncError error={error} variant={'inline'} onRetry={mutate} />}
      <Flexbox
        horizontal
        align={'center'}
        gap={8}
        justify={'space-between'}
        paddingInline={16}
        style={{ flexShrink: 0, minHeight: densityVars.headerHeight }}
      >
        <Text ellipsis type={'secondary'}>
          {renderLayout ? formatSize(size) : `${name} · ${formatSize(size)}`}
        </Text>
        {url && (
          <Button
            icon={DownloadIcon}
            size={'small'}
            style={{ flexShrink: 0 }}
            onClick={() => downloadFile(url, name)}
          >
            {t('download')}
          </Button>
        )}
      </Flexbox>
      <Flexbox flex={1} style={{ minHeight: 0, overflow: 'auto' }}>
        <FileViewer {...data} id={data.fileId ?? data.id} key={fileId} />
      </Flexbox>
    </Flexbox>,
    data,
  );
};
