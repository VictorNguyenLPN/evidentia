import { lambdaClient } from '@/libs/trpc/client';
import type { SharedLegalDocument, SharedLegalDocumentSummary } from '@/types/legalDocument';

export const legalDocumentService = {
  get: (id: string): Promise<SharedLegalDocument> => lambdaClient.legalDocument.get.query({ id }),
  list: (): Promise<SharedLegalDocumentSummary[]> => lambdaClient.legalDocument.list.query(),
};
