import { FilesTabs } from '@/types/files';

export const PRIVATE_RESOURCE_PATH = '/spaces';
export const SHARED_LEGAL_PATH = '/public-documents';

export const publicDocumentPath = (id: string) => `${SHARED_LEGAL_PATH}/${encodeURIComponent(id)}`;

export const driveCategories = [
  FilesTabs.Pages,
  FilesTabs.Documents,
  FilesTabs.Images,
  FilesTabs.Videos,
  FilesTabs.Audios,
  FilesTabs.Files,
  FilesTabs.Websites,
];

export const driveCategory = (value: string | null) =>
  driveCategories.find((category) => category === value);

export const driveCategoryPath = (category: FilesTabs) =>
  driveCategories.includes(category) ? `/spaces?type=${category}` : PRIVATE_RESOURCE_PATH;

export const spacesItemPath = (id: string) =>
  `${PRIVATE_RESOURCE_PATH}?${new URLSearchParams({ item: id })}`;

export const fullPageId = (id: string) => (id.startsWith('docs_') ? id : `docs_${id}`);

export const docsPagePath = (id: string) => spacesItemPath(fullPageId(id));
export const docsFilePath = spacesItemPath;

export const scopedItemPath = (kind: 'page' | 'file', id: string) =>
  `/spaces/${kind}s/${encodeURIComponent(kind === 'page' ? fullPageId(id) : id)}`;
