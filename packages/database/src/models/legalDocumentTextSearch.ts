import {
  type LegalDocumentBody,
  SHARED_LEGAL_TEXT_MAX_PAGE,
  SHARED_LEGAL_TEXT_MIN_QUERY,
  type SharedLegalTextHit,
  type SharedLegalTextSearchInput,
  type SharedLegalTextSearchResult,
} from '@lobechat/types';
import { asc, sql } from 'drizzle-orm';

import { legalDocuments } from '../schemas/legalDocument';
import type { LobeChatDatabase } from '../types';
import { legalSearchAccents, selectCanonicalLegalDocuments } from './legalDocumentCatalogue';

const PAGE_SIZE = 15;
const replacements = new Map(
  legalSearchAccents.flatMap(([ascii, letters]) =>
    [...letters, ...letters.toUpperCase()].map((letter) => [letter, ascii] as const),
  ),
);
const searchLetters = new RegExp(`[A-Z${[...replacements.keys()].join('')}]`, 'g');
const readable = (text: string) => text.normalize('NFC').replaceAll(/\s+/g, ' ').trim();
// Folding keeps character offsets aligned with the displayed excerpt.
const fold = (text: string) =>
  text.replaceAll(searchLetters, (letter) => replacements.get(letter) ?? letter.toLowerCase());

const documentFields = {
  id: legalDocuments.id,
  identity: legalDocuments.identity,
  issueDate: legalDocuments.issueDate,
  title: legalDocuments.title,
};
type Section = {
  lines: Array<{ exact: string; folded: string }>;
  path: number[];
  section: string | null;
};
type IndexedDocument = Omit<SharedLegalTextHit, 'match' | 'path' | 'section' | 'snippet'> & {
  sections: Section[];
};
type CorpusDB = Pick<LobeChatDatabase, 'select' | 'selectDistinctOn'>;
const indexes = new WeakMap<CorpusDB, { revision: string; items: Promise<IndexedDocument[]> }>();

const collectSections = (body: LegalDocumentBody) => {
  const sections: Section[] = [];
  const add = (path: number[], headings: string[], paragraphs: string[]) => {
    const heading = headings.at(-1);
    const lines = (heading ? [heading, ...paragraphs] : paragraphs)
      .map(readable)
      .filter(Boolean)
      .map((exact) => ({ exact, folded: fold(exact) }));
    if (lines.length)
      sections.push({ lines, path, section: headings.slice(-3).join(' · ') || null });
  };
  const walk = (nodes: LegalDocumentBody['sections'], prefix: number[], parents: string[]) =>
    nodes.forEach(({ children, heading, paragraphs }, index) => {
      const path = [...prefix, index];
      const headings = [...parents, heading];
      add(path, headings, paragraphs);
      walk(children, path, headings);
    });

  add([], [], body.preamble);
  walk(body.sections, [], []);
  return sections;
};

const loadIndex = async (db: CorpusDB) => {
  // Curated imports update the source checksum or modification time. Check the
  // revision on every request and share in-flight index construction per database.
  const [{ revision }] = await db
    .select({
      revision: sql<string>`md5(coalesce(string_agg(
      ${legalDocuments.id} || ':' || ${legalDocuments.sourceSha256} || ':' || ${legalDocuments.updatedAt},
      ',' order by ${legalDocuments.id}
    ), ''))`,
    })
    .from(legalDocuments);
  const cached = indexes.get(db);
  if (cached?.revision === revision) return cached.items;
  const canonical = selectCanonicalLegalDocuments(db);
  const items = db
    .select({ ...documentFields, body: legalDocuments.body })
    .from(legalDocuments)
    .innerJoin(canonical, sql`${legalDocuments.id} = ${canonical.id}`)
    .orderBy(
      sql`${legalDocuments.issueDate} desc nulls last`,
      asc(legalDocuments.title),
      asc(legalDocuments.id),
    )
    .then((docs) => docs.map(({ body, ...doc }) => ({ ...doc, sections: collectSections(body) })));
  const entry = { items, revision };
  indexes.set(db, entry);
  try {
    return await items;
  } catch (error) {
    if (indexes.get(db) === entry) indexes.delete(db);
    throw error;
  }
};

/** Find the first matching line in each section of the shared reader's corpus. */
export const searchLegalDocumentText = async (
  db: CorpusDB,
  { page, query }: SharedLegalTextSearchInput,
): Promise<SharedLegalTextSearchResult> => {
  const keyword = fold(readable(query));
  const hits: SharedLegalTextHit[] = [];
  if (keyword.length < SHARED_LEGAL_TEXT_MIN_QUERY) return { hasMore: false, hits };
  const offset = (page - 1) * PAGE_SIZE;
  let matches = 0;
  for (const { sections, ...doc } of await loadIndex(db)) {
    for (const { lines, path, section } of sections) {
      for (const { exact, folded } of lines) {
        const position = folded.indexOf(keyword);
        if (position < 0) continue;
        if (matches >= offset) {
          if (hits.length === PAGE_SIZE)
            return { hasMore: page < SHARED_LEGAL_TEXT_MAX_PAGE, hits };
          const start = Math.max(0, position - 72);
          const end = position + keyword.length + 108;
          const prefix = start > 0 ? '…' : '';
          const snippet = `${prefix}${exact.slice(start, end)}${end < exact.length ? '…' : ''}`;
          const matchStart = position - start + prefix.length;
          hits.push({
            ...doc,
            match: { end: matchStart + keyword.length, start: matchStart },
            path,
            section,
            snippet,
          });
        }
        matches += 1;
        break;
      }
    }
  }
  return { hasMore: false, hits };
};
