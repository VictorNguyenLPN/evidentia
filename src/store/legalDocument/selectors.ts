import type { LegalDocumentState } from './initialState';

export const legalDocumentSelectors = {
  detail: (id?: string) => (state: LegalDocumentState) => (id ? state.detail[id] : undefined),
  list: (state: LegalDocumentState) => state.lists.all,
};
