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

export interface SharedLegalTextSearchInput {
  page: number;
  query: string;
}

export interface SharedLegalTextHit {
  id: string;
  identity: string;
  issueDate: string | null;
  match: { end: number; start: number };
  path: number[];
  section: string | null;
  snippet: string;
  title: string;
}

export interface SharedLegalTextSearchResult {
  hasMore: boolean;
  hits: SharedLegalTextHit[];
}

export const SHARED_LEGAL_TEXT_MAX_PAGE = 100;
export const SHARED_LEGAL_TEXT_MAX_QUERY = 120;
export const SHARED_LEGAL_TEXT_MIN_QUERY = 3;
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
