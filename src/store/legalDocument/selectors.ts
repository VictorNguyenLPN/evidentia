import type { SharedLegalCatalogueInput, SharedLegalTextSearchInput } from '@/types/legalDocument';

import type { LegalDocumentState } from './initialState';
import { legalCatalogueResource, legalTextSearchResource } from './projection';

export const legalDocumentSelectors = {
  detail: (id?: string) => (state: LegalDocumentState) => (id ? state.detail[id] : undefined),
  embeddingSummary: (state: LegalDocumentState) => state.embeddingSummaries.all,
  catalogue: (input: SharedLegalCatalogueInput) => (state: LegalDocumentState) =>
    state.cataloguePages[legalCatalogueResource.key(input)],
  facets: (state: LegalDocumentState) => state.facets.all,
  textSearch: (input: SharedLegalTextSearchInput | null) => (state: LegalDocumentState) =>
    input ? state.textSearches[legalTextSearchResource.key(input)] : undefined,
};
