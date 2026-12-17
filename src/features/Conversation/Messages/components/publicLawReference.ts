import type { LegalSection, PublicLawReference, SharedLegalDocument } from '@lobechat/types';

export const publicLawReferenceId = (messageId: string, number: number) =>
  `law-reference-${encodeURIComponent(messageId)}-${number}`;

export const resolveReferenceArticle = (
  document: SharedLegalDocument,
  reference: PublicLawReference,
) => {
  if (
    document.id !== reference.documentId ||
    !reference.articlePath?.length ||
    !reference.documentUpdatedAt ||
    Date.parse(reference.documentUpdatedAt) !== new Date(document.updatedAt).getTime()
  )
    return;

  const path: number[] = [];
  let sections = document.body.sections;
  let section: LegalSection | undefined;
  for (const heading of reference.articlePath) {
    const index = sections.findIndex((item) => item.heading === heading);
    section = sections[index];
    if (!section) return;
    path.push(index);
    sections = section.children;
  }
  if (section) return { path, section };
};
