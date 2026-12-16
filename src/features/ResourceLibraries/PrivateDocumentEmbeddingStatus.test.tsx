import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AsyncTaskStatus, FILE_INDEXING_STOPPED } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

import { PrivateDocumentEmbeddingStatus } from './PrivateDocumentEmbeddingStatus';

vi.mock('@/store/file', () => ({
  useFileStore: (selector: (state: { controlFileIndexing: () => void }) => unknown) =>
    selector({ controlFileIndexing: vi.fn() }),
}));

const row: ResourceItem = {
  createdAt: new Date(0),
  fileType: 'text/plain',
  id: 'file-a',
  name: 'Example.txt',
  size: 32,
  sourceType: 'file',
  updatedAt: new Date(0),
};

describe('private document embedding status', () => {
  it('explains the missing chunks and offers Start only when chunks are available', () => {
    const view = render(<PrivateDocumentEmbeddingStatus canEdit row={row} />);

    expect(screen.getByText('libraries.embeddingWaitingForChunks')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    view.rerender(
      <PrivateDocumentEmbeddingStatus
        canEdit
        row={{ ...row, chunkCount: 2, chunkingStatus: AsyncTaskStatus.Success }}
      />,
    );
    expect(screen.getByRole('button', { name: 'libraries.startEmbedding' })).toBeEnabled();
  });

  it('writes out the stopped state alongside the embedding percentage', () => {
    render(
      <PrivateDocumentEmbeddingStatus
        canEdit={false}
        row={{
          ...row,
          chunkCount: 2,
          chunkingStatus: AsyncTaskStatus.Success,
          embeddedChunkCount: 1,
          embeddingStatus: FILE_INDEXING_STOPPED,
        }}
      />,
    );

    expect(screen.getByText(/libraries\.stopped.*50%/)).toBeVisible();
  });

  it('shows a terminal empty state when chunking completed with zero chunks', () => {
    render(
      <PrivateDocumentEmbeddingStatus
        canEdit
        row={{ ...row, chunkCount: 0, chunkingStatus: AsyncTaskStatus.Success }}
      />,
    );
    expect(screen.getByText('libraries.embeddingNoChunks')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
