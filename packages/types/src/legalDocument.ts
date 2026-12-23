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

export type LegalDocumentImportSourceKind = 'vbvppl_crawler_v1' | 'evidentia_json';

export type LegalDocumentImportBatchStatus = 'staged' | 'applied' | 'failed' | 'discarded';

export type LegalDocumentImportAction = 'new' | 'changed' | 'unchanged' | 'invalid';

export interface LegalImportIssue {
  code: string;
  field?: string;
  message: string;
  severity: 'warning' | 'error';
}

export interface LegalImportCrawlerError {
  code: string;
  message: string;
  sourceGuid?: string | null;
  url?: string | null;
}

export interface LegalImportBatchSummary {
  changedCount: number;
  crawlerErrorCount: number;
  invalidCount: number;
  newCount: number;
  total: number;
  unchangedCount: number;
}

export interface NormalizedLegalDocumentPayload {
  body: LegalDocumentBody;
  effectDate: string | null;
  effectStatus: string | null;
  id: string;
  identity: string;
  issueDate: string | null;
  metadata: Record<string, unknown>;
  sourceSha256: string;
  sourceUrl: string;
  title: string;
  warningCount: number;
}

export interface LegalDocumentImportCandidateSummary {
  action: LegalDocumentImportAction;
  changedFields: string[];
  errors: LegalImportIssue[];
  expectedPreviousSha256: string | null;
  identity: string;
  position: number;
  semanticSha256: string | null;
  sourceKey: string | null;
  sourceUrl: string | null;
  targetDocumentId: string | null;
  title: string;
  warnings: LegalImportIssue[];
}

export interface LegalDocumentImportBatchPreview {
  candidates: LegalDocumentImportCandidateSummary[];
  crawlerErrors: LegalImportCrawlerError[];
  payloadSha256: string;
  sourceKind: LegalDocumentImportSourceKind;
  sourceRef: string | null;
  summary: LegalImportBatchSummary;
}

export interface LegalDocumentImportBatchRecord extends LegalDocumentImportBatchPreview {
  actorId: string;
  appliedAt: Date | null;
  createdAt: Date;
  errorMessage: string | null;
  id: string;
  status: LegalDocumentImportBatchStatus;
  updatedAt: Date;
}

export interface LegalDocumentRevisionSyncStatus {
  eligibleDocuments: number;
  indexedCurrentDocuments: number;
  indexRevision: number;
  metadataOnlyDocuments: number;
  pendingDocumentIds: string[];
  pendingIndexDocuments: number;
  totalDocuments: number;
}
