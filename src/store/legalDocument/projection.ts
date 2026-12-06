import { defineReplica } from '@/libs/replica';
import type { SharedLegalDocument, SharedLegalDocumentSummary } from '@/types/legalDocument';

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
