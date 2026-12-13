import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { DocumentModel } from '@/database/models/document';
import {
  personalPageShare,
  shareablePage,
  viewerGrant,
} from '@/database/models/personalResourceViewer';
import {
  documents,
  documentShares,
  documentShareViewers,
  personalResourceViewers,
} from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { DocumentService } from '@/server/services/document';
import {
  updateDocumentFromInput,
  type UpdateDocumentInput,
} from '@/server/services/document/writeFlow';
import { resolveEnterpriseContentScopes } from '@/server/services/enterpriseKnowledge/contentAccess';

export const readPublicPage = async (
  db: LobeChatDatabase,
  shareId: string,
  viewerId?: string | null,
) => {
  if (!z.uuid().safeParse(shareId).success) return;

  const [page] = await db
    .select({
      content: documents.content,
      id: documents.id,
      ownerId: documents.userId,
      title: documents.title,
    })
    .from(documentShares)
    .innerJoin(documents, personalPageShare(documents.id, documents.userId))
    .where(
      and(
        eq(documentShares.id, shareId),
        eq(documentShares.visibility, 'link'),
        shareablePage(db, documents),
      ),
    )
    .limit(1);
  if (!page) return;
  await resolveEnterpriseContentScopes({ serverDB: db }, [page.id]);

  if (viewerId && viewerId !== page.ownerId) {
    await db
      .insert(documentShareViewers)
      .values({ shareId, userId: viewerId })
      .onConflictDoNothing();
  }

  return { content: page.content, title: page.title };
};

export const updatePersonalPageAsEditor = async (
  db: LobeChatDatabase,
  userId: string,
  input: UpdateDocumentInput,
) =>
  db.transaction(async (tx) => {
    const serverDB = tx as unknown as LobeChatDatabase;
    const [page] = await serverDB
      .select({ ownerId: documents.userId })
      .from(documents)
      .innerJoin(
        personalResourceViewers,
        viewerGrant('document', documents.id, documents.userId, userId),
      )
      .where(
        and(
          eq(documents.id, input.id),
          shareablePage(serverDB, documents),
          eq(personalResourceViewers.accessLevel, 'edit'),
        ),
      )
      // Hold the grant through the save so a downgrade or revocation cannot interleave.
      .for('update', { of: [documents, personalResourceViewers] });

    if (!page) throw new TRPCError({ code: 'NOT_FOUND' });
    if (
      input.fileType !== undefined ||
      input.metadata !== undefined ||
      input.parentId !== undefined ||
      input.restoreFromHistoryId !== undefined
    )
      throw new TRPCError({ code: 'FORBIDDEN' });
    if (!input.expectedUpdatedAt)
      throw new TRPCError({ code: 'CONFLICT', message: 'Reload the page before editing' });

    await resolveEnterpriseContentScopes({ serverDB }, [input.id]);
    return updateDocumentFromInput(
      {
        documentModel: new DocumentModel(serverDB, page.ownerId),
        documentService: new DocumentService(serverDB, page.ownerId),
        serverDB,
        userId: page.ownerId,
      },
      {
        breakAutosaveWindow: input.breakAutosaveWindow,
        content: input.content,
        editorData: input.editorData,
        expectedUpdatedAt: input.expectedUpdatedAt,
        history: { editorIds: [userId] },
        id: input.id,
        saveSource: 'autosave',
        title: input.title,
      },
    );
  });
