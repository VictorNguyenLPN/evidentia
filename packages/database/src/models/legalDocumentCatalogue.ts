import type { SharedLegalCatalogueInput, SharedLegalCataloguePage } from '@lobechat/types';
import { and, asc, count, eq, isNull, or, sql, type SQLWrapper } from 'drizzle-orm';

import { legalDocuments } from '../schemas/legalDocument';
import type { LobeChatDatabase } from '../types';

type CatalogueDB = Pick<LobeChatDatabase, 'select' | 'selectDistinctOn'>;

export type LegalDocumentReference =
  | { identity: string; title?: never; year?: never }
  | { identity?: never; title: string; year: string };

export const legalDocumentReferenceIds = ({ identity, title, year }: LegalDocumentReference) =>
  identity !== undefined
    ? sql`SELECT id FROM legal_documents WHERE upper(identity) = upper(${identity})`
    : sql`SELECT id FROM (
        SELECT id, min(upper(identity)) OVER () = max(upper(identity)) OVER () AS unambiguous
        FROM legal_documents
        WHERE left(issue_date, 4) = ${year}
          AND regexp_replace(trim(CASE WHEN right(lower(title), length(identity) + 4) = ' số ' || lower(identity)
            THEN left(lower(title), -length(identity) - 4) ELSE lower(title) END),
            '[[:space:]]+', ' ', 'g') = lower(${title.trim().replaceAll(/\s+/g, ' ')})
      ) AS editions WHERE unambiguous`;

const legalSearchAccents = [
  ['a', 'àáạảãâầấậẩẫăằắặẳẵ'],
  ['d', 'đ'],
  ['e', 'èéẹẻẽêềếệểễ'],
  ['i', 'ìíịỉĩ'],
  ['o', 'òóọỏõôồốộổỗơờớợởỡ'],
  ['u', 'ùúụủũưừứựửữ'],
  ['y', 'ỳýỵỷỹ'],
] as const;
const inputCharacters = legalSearchAccents.flatMap(([, letters]) => [...letters]).join('');
const outputCharacters = legalSearchAccents
  .map(([letter, variants]) => letter.repeat(variants.length))
  .join('');
const fold = (value: SQLWrapper | string) =>
  sql<string>`translate(lower(${value}), ${inputCharacters}, ${outputCharacters})`;

export const legalDocumentSummaryFields = {
  documentType: sql<
    string | null
  >`${legalDocuments.metadata}->'legal'->'sourceMetadata'->>'document_type'`.as('document_type'),
  effectDate: legalDocuments.effectDate,
  effectStatus: legalDocuments.effectStatus,
  id: legalDocuments.id,
  identity: legalDocuments.identity,
  issueDate: legalDocuments.issueDate,
  title: legalDocuments.title,
};

// VBPL uses both /12345 and /document-title--12345 for the same source.
export const canonicalLegalSource = (sourceUrl: SQLWrapper, id: SQLWrapper) =>
  sql<string>`coalesce(
    case when ${sourceUrl} ~* '^https?://(www\\.)?vbpl\\.vn/van-ban/chi-tiet/'
      then 'vbpl:' || substring(split_part(split_part(${sourceUrl}, '?', 1), '#', 1) from '(?:/|--)([0-9]+)/*$')
    end,
    ${id}
  )`;

const selectCanonicalLegalDocuments = (db: CatalogueDB) => {
  const source = canonicalLegalSource(legalDocuments.sourceUrl, legalDocuments.id);
  const identity = [
    source,
    legalDocuments.identity,
    legalDocuments.title,
    legalDocuments.issueDate,
    legalDocuments.effectDate,
    legalDocuments.effectStatus,
    legalDocuments.sourceSha256,
  ];
  return db
    .selectDistinctOn(identity, legalDocumentSummaryFields)
    .from(legalDocuments)
    .orderBy(...identity, asc(legalDocuments.id))
    .as('canonical_legal_documents');
};

export const browseLegalDocuments = async (
  db: CatalogueDB,
  input: SharedLegalCatalogueInput,
): Promise<SharedLegalCataloguePage> => {
  const docs = selectCanonicalLegalDocuments(db);
  const q = input.q.normalize('NFC').trim();
  const search = q
    ? or(
        sql`strpos(${fold(docs.title)}, ${fold(q)}) > 0`,
        sql`strpos(${fold(docs.identity)}, ${fold(q)}) > 0`,
      )
    : undefined;
  const type =
    input.type === 'unknown'
      ? isNull(docs.documentType)
      : input.type
        ? eq(docs.documentType, input.type)
        : undefined;
  const status =
    input.status === 'unknown'
      ? isNull(docs.effectStatus)
      : input.status
        ? eq(docs.effectStatus, input.status)
        : undefined;
  const filter = and(search, type, status);
  const [{ value: total }] = await db.select({ value: count() }).from(docs).where(filter);
  const page = Math.min(input.page, Math.max(1, Math.ceil(total / input.pageSize)));
  if (!total) return { page, rows: [], total };
  const date = input.sort === 'effective-desc' ? docs.effectDate : docs.issueDate;
  const order = input.sort === 'title-asc' ? [] : [sql`${date} desc nulls last`];
  const rows = await db
    .select()
    .from(docs)
    .where(filter)
    .orderBy(...order, asc(fold(docs.title)), asc(docs.id))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize);
  return { page, rows, total };
};

export const legalCatalogueFacets = (db: CatalogueDB) => {
  const docs = selectCanonicalLegalDocuments(db);
  return db
    .select({ count: count(), documentType: docs.documentType, effectStatus: docs.effectStatus })
    .from(docs)
    .groupBy(docs.documentType, docs.effectStatus);
};
