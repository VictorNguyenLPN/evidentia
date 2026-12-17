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
