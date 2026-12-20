import type { LegalSection, PublicLawReference } from '@lobechat/types';
import { legalDocumentMarkdown } from '@lobechat/utils/legalDocument';
import { withTimeout } from 'es-toolkit';

import { LegalDocumentModel } from '@/database/models/legalDocument';
import type { LobeChatDatabase } from '@/database/types';
import { publicDocumentPath } from '@/features/ResourceLibraries/paths';

import { logPublicLawFailure } from './diagnostics';

const ARTICLE_LOOKUP_TIMEOUT_MS = 3000;
const MAX_ARTICLE_CONTEXT_LENGTH = 50_000;
const articleLookup =
  /^(?:(?:hãy\s+)?(tìm(?:\s+cho\s+tôi)?|tra\s+cứu|cho\s+tôi\s+xem|trích\s+dẫn|xem)\s+)?(?:(nội\s+dung|nguyên\s+văn)(?:\s+của)?\s+)?điều\s+(\d+\p{L}?)\s+(?:(?:của|trong|theo|tại)\s+)?(.+)$/iu;
const documentIdentity = /^(?:số\s+)?(\d+\/\d{4}\/[\p{L}\d-]+)$/iu;
const documentWithYear = /^(\p{L}[^,;!?]*?)\s+(?:năm\s+)?([12]\d{3})$/iu;

const findArticles = (
  sections: LegalSection[],
  heading: RegExp,
  parent: string[] = [],
): { path: string[]; section: LegalSection }[] =>
  sections.flatMap((section) => {
    const path = [...parent, section.heading];
    return heading.test(section.heading)
      ? [{ path, section }]
      : findArticles(section.children, heading, path);
  });

export const resolvePublicLawArticleEvidence = async (
  db: LobeChatDatabase,
  question: string,
  signal?: AbortSignal,
) => {
  const match = question
    .normalize('NFC')
    .trim()
    .replace(/[.!?]+$/u, '')
    .trimEnd()
    .match(articleLookup);
  if (!match) return;
  const [, action, wording, article, documentName] = match;
  if ((!action && !wording) || documentName.length > 180) return;
  const identity = documentName.match(documentIdentity)?.[1];
  const named = documentName.match(documentWithYear);
  const documentReference = identity ? { identity } : named && { title: named[1], year: named[2] };
  if (!documentReference) return;

  try {
    signal?.throwIfAborted();
    const document = await withTimeout(
      () => new LegalDocumentModel(db).findByReference(documentReference),
      ARTICLE_LOOKUP_TIMEOUT_MS,
    );
    signal?.throwIfAborted();
    if (!document) return;

    const heading = new RegExp(`^Điều\\s+${article}(?=[\\s.:–—-]|$)`, 'iu');
    const articles = findArticles(document.body.sections, heading);
    if (articles.length !== 1) return;
    const [{ path, section }] = articles;
    if (!section.paragraphs.length && !section.children.length) return;

    const excerpt = legalDocumentMarkdown({ preamble: [], sections: [section] });
    if (excerpt.length > MAX_ARTICLE_CONTEXT_LENGTH) return;
    const source = { documentId: document.id, identity: document.identity, title: document.title };
    const reference: PublicLawReference = {
      ...source,
      articlePath: path,
      documentUpdatedAt: document.updatedAt.toISOString(),
      excerpts: [section.paragraphs[0] || section.children[0].heading],
      hierarchyPath: [document.title, ...path],
      number: 1,
    };

    return {
      evidence: {
        citation: `[1](${publicDocumentPath(document.id)})`,
        effectDate: document.effectDate,
        effectStatus: document.effectStatus,
        excerpt,
        hierarchyPath: reference.hierarchyPath,
        identity: source.identity,
        title: source.title,
      },
      reference,
      source,
    };
  } catch (error) {
    signal?.throwIfAborted();
    logPublicLawFailure('exact article evidence', error);
  }
};
