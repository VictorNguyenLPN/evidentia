import { CUSTOM_DOCUMENT_FILE_TYPE } from '@lobechat/const';
import { ordinaryDocumentAccessScope } from '@lobechat/types';
import { and, eq, exists, isNull, ne, or, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import { documents, documentShares, documentShareViewers, users } from '../schemas';
import { personalResourceViewers } from '../schemas/personalResourceViewer';
import type { LobeChatDatabase } from '../types';
import { documentMatchesAccessScope } from '../utils/documentVisibility';
import { notAgentShareFileReference } from '../utils/fileVisibility';
import { notTrashed } from '../utils/softDelete';

export type PersonalResourceKind = 'conversation' | 'document' | 'file';
export type PersonalAccessLevel = 'view' | 'edit';

const resourceKeys = {
  conversation: 'conversationShareId',
  document: 'documentId',
  file: 'fileId',
} as const;
const resourceColumn = (kind: PersonalResourceKind) => personalResourceViewers[resourceKeys[kind]];

export const viewerGrant = (
  kind: PersonalResourceKind,
  resourceId: AnyPgColumn | string,
  ownerId: AnyPgColumn | string,
  viewerId: string,
) =>
  and(
    eq(resourceColumn(kind), resourceId),
    eq(personalResourceViewers.ownerId, ownerId),
    eq(personalResourceViewers.viewerId, viewerId),
  );

export const shareablePage = (
  db: LobeChatDatabase,
  page: Record<
    'workspaceId' | 'isDeleted' | 'fileType' | 'sourceType' | 'fileId' | 'metadata',
    AnyPgColumn
  >,
) =>
  and(
    isNull(page.workspaceId),
    notTrashed(page.isDeleted),
    eq(page.fileType, CUSTOM_DOCUMENT_FILE_TYPE),
    ne(page.sourceType, 'file'),
    documentMatchesAccessScope(page.metadata, ordinaryDocumentAccessScope),
    notAgentShareFileReference(db, page.fileId),
  );

export const personalPageShare = (id: AnyPgColumn | string, ownerId: AnyPgColumn | string) =>
  and(
    eq(documentShares.documentId, id),
    eq(documentShares.userId, ownerId),
    isNull(documentShares.workspaceId),
  );

export const personalPageAccess = (
  db: LobeChatDatabase,
  id: AnyPgColumn,
  ownerId: AnyPgColumn,
  userId: string,
) =>
  or(
    eq(personalResourceViewers.viewerId, userId),
    exists(
      db
        .select({ one: sql`1` })
        .from(documentShares)
        .innerJoin(documentShareViewers, eq(documentShareViewers.shareId, documentShares.id))
        .where(
          and(
            personalPageShare(id, ownerId),
            eq(documentShares.visibility, 'link'),
            eq(documentShareViewers.userId, userId),
          ),
        ),
    ),
  );

export class PersonalResourceViewerModel {
  constructor(
    private readonly db: LobeChatDatabase,
    private readonly ownerId: string,
  ) {}

  list = (kind: PersonalResourceKind, id: string) =>
    this.db
      .select({
        accessLevel: personalResourceViewers.accessLevel,
        email: users.email,
        id: users.id,
        name: users.fullName,
      })
      .from(personalResourceViewers)
      .innerJoin(users, eq(users.id, personalResourceViewers.viewerId))
      .where(and(eq(personalResourceViewers.ownerId, this.ownerId), eq(resourceColumn(kind), id)))
      .orderBy(users.fullName, users.id);

  grant = (
    kind: PersonalResourceKind,
    id: string,
    viewerId: string,
    accessLevel: PersonalAccessLevel,
  ) =>
    this.db
      .insert(personalResourceViewers)
      .values({
        [resourceKeys[kind]]: id,
        accessLevel,
        ownerId: this.ownerId,
        viewerId,
      })
      .onConflictDoUpdate({
        set: { accessLevel },
        target: [
          resourceColumn(kind),
          personalResourceViewers.viewerId,
          personalResourceViewers.ownerId,
        ],
      });

  revoke = (kind: PersonalResourceKind, id: string, viewerId: string) =>
    this.db.delete(personalResourceViewers).where(viewerGrant(kind, id, this.ownerId, viewerId));

  static hasFileGrant = async (
    db: LobeChatDatabase,
    id: string,
    ownerId: string,
    viewerId: string,
  ) =>
    (
      await db
        .select({ id: personalResourceViewers.fileId })
        .from(personalResourceViewers)
        .where(viewerGrant('file', id, ownerId, viewerId))
        .limit(1)
    ).length > 0;

  static findGrantedPage = async (db: LobeChatDatabase, id: string, viewerId: string) => {
    const [row] = await db
      .select({ accessLevel: personalResourceViewers.accessLevel, page: documents })
      .from(documents)
      .leftJoin(
        personalResourceViewers,
        viewerGrant('document', documents.id, documents.userId, viewerId),
      )
      .where(
        and(
          eq(documents.id, id),
          shareablePage(db, documents),
          personalPageAccess(db, documents.id, documents.userId, viewerId),
        ),
      )
      .limit(1);
    return row ? { ...row.page, personalAccess: row.accessLevel ?? 'view' } : undefined;
  };
}
