import { lambdaClient } from '@/libs/trpc/client';
import type {
  SharedLegalDocument,
  SharedLegalDocumentSummary,
  SharedLegalEmbeddingSummary,
} from '@/types/legalDocument';

export const legalDocumentService = {
  embeddingSummary: (): Promise<SharedLegalEmbeddingSummary> =>
    lambdaClient.legalDocument.embeddingSummary.query(),
  get: (id: string): Promise<SharedLegalDocument> => lambdaClient.legalDocument.get.query({ id }),
  list: (): Promise<SharedLegalDocumentSummary[]> => lambdaClient.legalDocument.list.query(),
};
