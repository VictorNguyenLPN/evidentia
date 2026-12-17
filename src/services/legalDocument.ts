import { lambdaClient } from '@/libs/trpc/client';
import type {
  SharedLegalCatalogueFacet,
  SharedLegalCatalogueInput,
  SharedLegalCataloguePage,
  SharedLegalDocument,
  SharedLegalEmbeddingSummary,
  SharedLegalTextSearchInput,
  SharedLegalTextSearchResult,
} from '@/types/legalDocument';

export const legalDocumentService = {
  embeddingSummary: (): Promise<SharedLegalEmbeddingSummary> =>
    lambdaClient.legalDocument.embeddingSummary.query(),
  get: (id: string): Promise<SharedLegalDocument> => lambdaClient.legalDocument.get.query({ id }),
  browse: (input: SharedLegalCatalogueInput): Promise<SharedLegalCataloguePage> =>
    lambdaClient.legalDocument.browse.query(input),
  facets: (): Promise<SharedLegalCatalogueFacet[]> => lambdaClient.legalDocument.facets.query(),
  searchText: (input: SharedLegalTextSearchInput): Promise<SharedLegalTextSearchResult> =>
    lambdaClient.legalDocument.searchText.query(input),
};
