import type { SharedLegalTextSearchInput } from '@/types/legalDocument';

import type { LegalDocumentState } from './initialState';
import { legalTextSearchResource } from './projection';

export const legalDocumentSelectors = {
  detail: (id?: string) => (state: LegalDocumentState) => (id ? state.detail[id] : undefined),
  embeddingSummary: (state: LegalDocumentState) => state.embeddingSummaries.all,
  list: (state: LegalDocumentState) => state.lists.all,
  textSearch: (input: SharedLegalTextSearchInput | null) => (state: LegalDocumentState) =>
    input ? state.textSearches[legalTextSearchResource.key(input)] : undefined,
};
