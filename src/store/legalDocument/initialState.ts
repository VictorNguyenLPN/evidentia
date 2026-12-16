import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type {
  SharedLegalDocument,
  SharedLegalDocumentSummary,
  SharedLegalEmbeddingSummary,
  SharedLegalTextSearchResult,
} from '@/types/legalDocument';

export interface LegalDocumentState {
  detail: Record<string, SharedLegalDocument>;
  detailReplica: ReplicaState<SharedLegalDocument>;
  embeddingSummaries: Record<string, SharedLegalEmbeddingSummary>;
  embeddingSummaryReplica: ReplicaState<SharedLegalEmbeddingSummary>;
  listReplica: ReplicaState<SharedLegalDocumentSummary[]>;
  lists: Record<string, SharedLegalDocumentSummary[]>;
  textSearches: Record<string, SharedLegalTextSearchResult>;
  textSearchReplica: ReplicaState<SharedLegalTextSearchResult>;
}

export const initialState: LegalDocumentState = {
  detail: {},
  detailReplica: createReplicaState(),
  embeddingSummaries: {},
  embeddingSummaryReplica: createReplicaState(),
  lists: {},
  listReplica: createReplicaState(),
  textSearchReplica: createReplicaState(),
  textSearches: {},
};
