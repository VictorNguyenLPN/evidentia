import { defineReplica } from '@/libs/replica';
import type {
  SharedLegalDocument,
  SharedLegalDocumentSummary,
  SharedLegalEmbeddingSummary,
  SharedLegalTextSearchInput,
  SharedLegalTextSearchResult,
} from '@/types/legalDocument';

export const legalListResource = defineReplica<Record<string, never>, SharedLegalDocumentSummary[]>(
  {
    key: () => 'all',
    name: 'sharedLegalDocuments',
    storage: 'memory',
    version: 1,
  },
);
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
