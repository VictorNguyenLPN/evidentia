import type { PublicLawReference } from '@lobechat/types';

import type { LobeChatDatabase } from '@/database/types';
import { loaderConfig } from '@/libs/document-loaders/loaders/config';
import { splitMarkdown, splitText } from '@/libs/document-loaders/splitter';
import { attachmentPassage, type PublicLawDialogueMessage } from '@/utils/publicLawDialogue';

import { logPublicLawFailure } from './diagnostics';

interface AttachmentInput {
  db: LobeChatDatabase;
  latest: PublicLawDialogueMessage;
  signal?: AbortSignal;
  userId: string;
  workspaceId?: string;
}

export const resolveAttachmentEvidence = async ({
  db,
  latest,
  signal,
  userId,
  workspaceId,
}: AttachmentInput) => {
  const documents = (latest.selections ?? []).map(({ id, title, content, format, truncated }) => ({
    content,
    id,
    markdown: format === 'markdown',
    title: title?.trim().slice(0, 320) || id,
    truncated: !!truncated,
  }));
  let incomplete = documents.some(({ truncated }) => truncated);
  if (latest.fileIds?.length) {
    try {
      const { KnowledgeBaseSearchService } = await import('@/server/services/knowledgeBase');
      const service = new KnowledgeBaseSearchService(db, userId, workspaceId);
      const files = await service.getFileContents(latest.fileIds);
      let remaining = 100_000;
      for (const file of files) {
        const content = file.content.slice(0, remaining);
        remaining -= content.length;
        const truncated = content.length < (file.originalCharCount ?? file.content.length);
        if (truncated || file.error || !content.trim()) incomplete = true;
        documents.push({
          content,
          id: file.fileId,
          markdown: /\.md(?:own)?$/i.test(file.filename),
          title: file.filename,
          truncated,
        });
      }
      if (files.length < latest.fileIds.length) incomplete = true;
    } catch (error) {
      signal?.throwIfAborted();
      logPublicLawFailure('attachment', error);
      incomplete = true;
    }
  }
  signal?.throwIfAborted();
  const references: PublicLawReference[] = [];
  const excerpts = documents.flatMap(({ content, id, markdown, title, truncated }) => {
    const split = markdown ? splitMarkdown : splitText;
    const chunks = split(content, loaderConfig).filter(({ pageContent }) => pageContent.trim());
    if (!chunks.length) incomplete = true;
    return chunks.map(({ metadata, pageContent }, index) => {
      const number = references.length + 1;
      const attachment = {
        index: index + 1,
        startLine: metadata.loc.lines.from,
        endLine: metadata.loc.lines.to,
      };
      const reference = {
        attachment,
        documentId: id,
        excerpts: [pageContent],
        identity: '',
        number,
        title,
      };
      references.push(reference);
      return { ...attachmentPassage(reference), truncated };
    });
  });
  return { excerpts, incomplete, references };
};
