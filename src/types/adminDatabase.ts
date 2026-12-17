import type {
  FilesConfigItem,
  SharedLegalEmbeddingModelStats,
  SharedLegalEmbeddingStats,
} from '@lobechat/types';

import type { ADMIN_DATABASE_GRAPHS, ADMIN_DATABASE_TABLES } from '@/const/admin';

export type AdminDatabaseTable = (typeof ADMIN_DATABASE_TABLES)[number];
export type AdminDatabaseGraph = (typeof ADMIN_DATABASE_GRAPHS)[number];

export interface AdminDatabaseTableStats {
  analyzedAt: string | null;
  canAnalyze: boolean;
  estimatedRows: number;
  name: AdminDatabaseTable;
  sizeBytes: number;
  vectorTypes: string[];
}

export interface AdminDatabaseVectorIndex {
  method: string;
  missing?: boolean;
  name: string;
  ready: boolean;
  table: AdminDatabaseTable;
}

export interface AdminDatabaseSnapshot {
  checkedAt: string;
  failedSections: Array<'postgres' | 'tables' | 'vector' | 'public-laws'>;
  graphs: Array<{ edges: AdminDatabaseTable; kind: AdminDatabaseGraph; nodes: AdminDatabaseTable }>;
  postgresVersion: string | null;
  publicLawIngestConfig: AdminPublicLawIngestConfig | null;
  sizeBytes: number | null;
  tables: AdminDatabaseTableStats[];
  vectorIndexes: AdminDatabaseVectorIndex[];
  vectorVersion: string | null;
}

export type AdminPublicLawIngestConfig =
  | { mode: 'environment'; selection: FilesConfigItem }
  | { mode: 'invalid' }
  | { mode: 'managed'; providers: AdminPublicLawEmbeddingProvider[] };

export interface AdminPublicLawEmbeddingProvider {
  id: string;
  models: Array<{ id: string; name: string }>;
  name: string;
}

export interface AdminPublicLawIngestInput {
  dimensions?: number;
  selection?: FilesConfigItem;
}

export type AdminPublicLawIngestBatch =
  | { preparedDocuments: number; stage: 'preparing' }
  | { dimensions: number | null; embedded: number; stage: 'embedding'; total: number };

export interface AdminGraphCheck {
  brokenEdges: number;
  checkedEdges: number;
}

export interface AdminLegalEmbeddingModel extends SharedLegalEmbeddingModelStats {
  dimensions: number | null;
  provider: string;
  recommended: boolean;
}

export interface AdminLegalEmbeddingCoverage extends SharedLegalEmbeddingStats {
  eligibleChunkCount: number;
  models: AdminLegalEmbeddingModel[];
}
