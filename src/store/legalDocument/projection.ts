import { defineReplica } from '@/libs/replica';
import type {
  SharedLegalCatalogueFacet,
  SharedLegalCatalogueInput,
  SharedLegalCataloguePage,
  SharedLegalDocument,
  SharedLegalEmbeddingSummary,
  SharedLegalTextSearchInput,
  SharedLegalTextSearchResult,
} from '@/types/legalDocument';

export const legalCatalogueResource = defineReplica<
  SharedLegalCatalogueInput,
  SharedLegalCataloguePage
>({
  key: ({ page, pageSize, q, sort, status, type }) =>
    JSON.stringify([page, pageSize, q, sort, status, type]),
  name: 'sharedLegalCatalogue',
  persist: { maxEntries: 20 },
  storage: 'memory',
  version: 1,
});
export const legalFacetsResource = defineReplica<
  Record<string, never>,
  SharedLegalCatalogueFacet[]
>({
  key: () => 'all',
  name: 'sharedLegalFacets',
  storage: 'memory',
  version: 1,
});
export const legalDetailResource = defineReplica<{ id: string }, SharedLegalDocument>({
  key: ({ id }) => id,
  name: 'sharedLegalDocument',
  storage: 'memory',
  version: 1,
});
export const legalTextSearchResource = defineReplica<
  SharedLegalTextSearchInput,
  SharedLegalTextSearchResult
>({
  key: ({ page, query }) => JSON.stringify([query, page]),
  name: 'sharedLegalTextSearch',
  storage: 'memory',
  version: 1,
});
export const legalEmbeddingSummaryResource = defineReplica<
  Record<string, never>,
  SharedLegalEmbeddingSummary
>({
  key: () => 'all',
  name: 'sharedLegalEmbeddingSummary',
  storage: 'memory',
  version: 1,
});
