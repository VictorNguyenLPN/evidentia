import { MAX_TEXT_CONTEXT_ITEM_CHARS } from '@lobechat/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildMessageContextSelections } from '../../utils/contextSelections';
import { readLibrarySource } from './readLibrarySource';

const mocks = vi.hoisted(() => ({
  fetchLaw: vi.fn(),
  readFiles: vi.fn(),
  readPage: vi.fn(),
  readSharedFile: vi.fn(),
}));

vi.mock('@/services/document', () => ({ documentService: { getDocumentById: mocks.readPage } }));
vi.mock('@/services/file', () => ({ fileService: { readSharedFileText: mocks.readSharedFile } }));
vi.mock('@/services/rag', () => ({ ragService: { getFileContents: mocks.readFiles } }));
vi.mock('@/store/legalDocument/action', () => ({
  legalDocumentActions: { fetchDetail: mocks.fetchLaw },
}));

const item = {
  createdAt: new Date(),
  fileType: 'application/pdf',
  id: 'file_contract',
  name: 'Contract.pdf',
  size: 100,
  sourceType: 'file' as const,
  updatedAt: new Date(),
};
const signal = new AbortController().signal;

beforeEach(() => vi.resetAllMocks());

describe('Library references for the message draft', () => {
  it('reads a Spaces page and sends its full body through the context-selection flow', async () => {
    const content = '# Notes\n\n' + 'Long paragraph. '.repeat(50);
    mocks.readPage.mockResolvedValue({ content });
    const selection = await readLibrarySource(
      {
        item: { ...item, fileType: 'custom/document', id: 'docs_notes', sourceType: 'document' },
        kind: 'spaces',
        title: 'Notes',
      },
      signal,
    );
    expect(mocks.readPage).toHaveBeenCalledWith('docs_notes');
    expect(selection).toMatchObject({ content, id: 'spaces:docs_notes', title: 'Notes' });
    expect(buildMessageContextSelections([selection!]).contextSelections[0]).toMatchObject({
      content,
      source: 'text',
    });
  });

  it('uses the original file ID for file-backed documents and the share ID for shared files', async () => {
    mocks.readFiles.mockResolvedValue([{ content: 'Contract clause' }]);
    mocks.readSharedFile.mockResolvedValue('Shared clause');
    const document = {
      ...item,
      fileId: item.id,
      id: 'docs_contract',
      sourceType: 'document' as const,
    };
    await expect(
      readLibrarySource({ item: document, kind: 'spaces', title: item.name }, signal),
    ).resolves.toMatchObject({ content: 'Contract clause', id: 'spaces:file_contract' });
    expect(mocks.readFiles).toHaveBeenCalledWith(['file_contract'], signal);

    await expect(
      readLibrarySource(
        { item: { ...item, shareId: 'link' }, kind: 'spaces', title: item.name },
        signal,
      ),
    ).resolves.toMatchObject({ content: 'Shared clause' });
    expect(mocks.readSharedFile).toHaveBeenCalledWith('link', signal);
    expect(mocks.readFiles).toHaveBeenCalledTimes(1);
  });

  it('includes public law text and provenance and skips records without a body', async () => {
    const law = { id: 'law_1', kind: 'law' as const, title: 'Public law' };
    const data = { identity: '01/2026', sourceUrl: 'https://example.com/law' };
    mocks.fetchLaw.mockResolvedValueOnce({
      applied: true,
      data: { ...data, body: { preamble: ['Applies nationally.'], sections: [] } },
    });
    await expect(readLibrarySource(law, signal)).resolves.toMatchObject({
      content: '01/2026\n\nApplies nationally.\n\nhttps://example.com/law',
      id: 'law:law_1',
      label: '01/2026',
      title: 'Public law',
    });
    mocks.fetchLaw.mockResolvedValueOnce({
      applied: true,
      data: { ...data, body: { preamble: [], sections: [] } },
    });
    await expect(readLibrarySource(law, signal)).resolves.toBeUndefined();
  });

  it('marks an oversized shared file as a preview and bounds the saved selection', async () => {
    mocks.readSharedFile.mockResolvedValue('x'.repeat(MAX_TEXT_CONTEXT_ITEM_CHARS + 1));
    const selection = await readLibrarySource(
      { item: { ...item, shareId: 'link' }, kind: 'spaces', title: item.name },
      signal,
    );
    expect(selection?.content).toHaveLength(MAX_TEXT_CONTEXT_ITEM_CHARS);
    expect(selection?.truncated).toBe(true);
    expect(buildMessageContextSelections([selection!]).contextSelections[0]).toMatchObject({
      source: 'text',
      truncated: true,
    });
  });
});
