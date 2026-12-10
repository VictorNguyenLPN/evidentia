import type { LegalDocumentState } from './initialState';

export const legalDocumentSelectors = {
  detail: (id?: string) => (state: LegalDocumentState) => (id ? state.detail[id] : undefined),
  embeddingSummary: (state: LegalDocumentState) => state.embeddingSummaries.all,
  list: (state: LegalDocumentState) => state.lists.all,
};
