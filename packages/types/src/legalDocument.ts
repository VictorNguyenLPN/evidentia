import type { FilesConfigItem } from './user/settings/filesConfig';

export interface LegalSection {
  children: LegalSection[];
  heading: string;
  paragraphs: string[];
}

export interface LegalDocumentBody {
  preamble: string[];
  sections: LegalSection[];
}

export interface SharedLegalDocumentSummary {
  documentType: string | null;
  effectDate: string | null;
  effectStatus: string | null;
  id: string;
  identity: string;
  issueDate: string | null;
  title: string;
}

export interface SharedLegalDocument extends SharedLegalDocumentSummary {
  body: LegalDocumentBody;
  sourceUrl: string;
  updatedAt: Date;
  warningCount: number;
}

export const SHARED_LEGAL_SORTS = ['issued-desc', 'effective-desc', 'title-asc'] as const;
export const SHARED_LEGAL_MAX_PAGE_SIZE = 100;
export const SHARED_LEGAL_MAX_QUERY_LENGTH = 120;

export interface SharedLegalCatalogueInput {
  page: number;
  pageSize: number;
  q: string;
  sort: (typeof SHARED_LEGAL_SORTS)[number];
  status: string;
  type: string;
}

export interface SharedLegalCataloguePage {
  page: number;
  rows: SharedLegalDocumentSummary[];
  total: number;
}

export interface SharedLegalCatalogueFacet {
  count: number;
  documentType: string | null;
  effectStatus: string | null;
}

export interface SharedLegalEmbeddingModelStats {
  documentCount: number;
  model: string;
  vectorCount: number;
}

export interface SharedLegalEmbeddingConfigurationStats extends SharedLegalEmbeddingModelStats {
  dimensions: number;
  provider: string;
}

export interface SharedLegalEmbeddingStats {
  documentCount: number;
  eligibleDocumentCount: number;
  metadataOnlyDocumentCount: number;
  models: SharedLegalEmbeddingModelStats[];
  vectorCount: number;
}

export interface SharedLegalEmbeddingSummary extends SharedLegalEmbeddingStats {
  recommendedModel: FilesConfigItem;
}
