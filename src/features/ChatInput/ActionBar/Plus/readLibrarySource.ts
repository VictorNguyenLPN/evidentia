import { type ChatContextContent, MAX_TEXT_CONTEXT_ITEM_CHARS } from '@lobechat/types';
import { legalDocumentMarkdown } from '@lobechat/utils/legalDocument';

import { documentService } from '@/services/document';
import { fileService } from '@/services/file';
import { ragService } from '@/services/rag';
import { legalDocumentActions } from '@/store/legalDocument/action';
import type { ResourceItem } from '@/types/resource';

export type LibrarySource =
  | { id: string; kind: 'law'; title: string }
  | { item: ResourceItem; kind: 'spaces'; title: string };

export const readLibrarySource = async (
  source: LibrarySource,
  signal: AbortSignal,
): Promise<ChatContextContent | undefined> => {
  let id: string;
  let content: string | undefined;
  let label: string | undefined;

  if (source.kind === 'law') {
    id = `law:${source.id}`;
    const { applied, data } = await legalDocumentActions.fetchDetail(source.id);
    if (!applied || !data) throw new Error('Public document unavailable');
    label = data.identity.trim() || undefined;
    const body = legalDocumentMarkdown(data.body).trim();
    if (body) content = [data.identity, body, data.sourceUrl].filter(Boolean).join('\n\n');
  } else {
    const { item } = source;
    id = `spaces:${item.fileId ?? item.id}`;
    if (item.shareId) {
      content = await fileService.readSharedFileText(item.shareId, signal);
    } else if (item.sourceType === 'file' || item.fileId) {
      const [file] = await ragService.getFileContents([item.fileId ?? item.id], signal);
      if (file?.error) throw new Error('File text unavailable');
      content = file?.content;
    } else {
      const page = await documentService.getDocumentById(item.id);
      content = page?.content ?? undefined;
    }
  }

  signal.throwIfAborted();
  if (!content?.trim()) return;

  return {
    content: content.slice(0, MAX_TEXT_CONTEXT_ITEM_CHARS),
    format: 'markdown',
    id,
    label,
    preview: content.slice(0, 320),
    source: 'text',
    title: source.title,
    ...(content.length > MAX_TEXT_CONTEXT_ITEM_CHARS && { truncated: true }),
    type: 'text',
  };
};
