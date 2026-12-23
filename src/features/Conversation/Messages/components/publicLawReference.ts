import type { LegalSection, PublicLawReference, SharedLegalDocument } from '@lobechat/types';

const provisionLabel = /^(?:(?:Điều|Khoản)\s+\d+\p{L}?|Điểm\s+\p{L})(?=[\s.:;,()–—-]|$)/iu;

const provisionOf = ({
  articlePath,
  hierarchyPath,
}: Pick<PublicLawReference, 'articlePath' | 'hierarchyPath'>) => {
  const headings = (hierarchyPath?.slice(1) ?? articlePath ?? [])
    .map((heading) => heading.trim().replaceAll(/\s+/gu, ' '))
    .filter(Boolean);
  const provisions = headings.flatMap((heading) => heading.match(provisionLabel)?.[0] ?? []);
  return provisions.reverse().join(' ') || headings.at(-1);
};

export const publicLawReferenceLabel = (
  reference: Pick<PublicLawReference, 'articlePath' | 'hierarchyPath' | 'title'>,
) => {
  const { title } = reference;
  const provision = provisionOf(reference);
  return provision ? `${provision}, ${title}` : title;
};

export const publicLawProcessingLabel = (
  source: Pick<PublicLawReference, 'articlePath' | 'hierarchyPath' | 'identity' | 'title'>,
) => {
  const label = source.identity.trim() || source.title;
  const provision = provisionOf(source);
  return provision ? `${provision} · ${label}` : label;
};

export const publicLawReferenceId = (messageId: string, number: number) =>
  `law-reference-${encodeURIComponent(messageId)}-${number}`;

export const resolveReferenceArticle = (
  document: SharedLegalDocument,
  reference: PublicLawReference,
) => {
  const headings = reference.hierarchyPath?.slice(1) ?? reference.articlePath;
  if (
    document.id !== reference.documentId ||
    !headings?.length ||
    !reference.documentUpdatedAt ||
    Date.parse(reference.documentUpdatedAt) !== new Date(document.updatedAt).getTime()
  )
    return;

  const path: number[] = [];
  let sections = document.body.sections;
  let section: LegalSection | undefined;
  for (const heading of headings) {
    const index = sections.findIndex((item) => item.heading === heading);
    section = sections[index];
    if (!section) return;
    path.push(index);
    sections = section.children;
  }
  if (section) return { path, section };
};
