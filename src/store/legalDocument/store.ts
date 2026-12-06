import { shallow } from 'zustand/shallow';
import { createWithEqualityFn } from 'zustand/traditional';

import { initialState, type LegalDocumentState } from './initialState';

export const useLegalDocumentStore = createWithEqualityFn<LegalDocumentState>()(
  () => initialState,
  shallow,
);
