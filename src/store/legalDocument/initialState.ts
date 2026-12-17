import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type {
  SharedLegalDocument,
  SharedLegalDocumentSummary,
  SharedLegalEmbeddingSummary,
} from '@/types/legalDocument';

export interface LegalDocumentState {
  detail: Record<string, SharedLegalDocument>;
  detailReplica: ReplicaState<SharedLegalDocument>;
  embeddingSummaries: Record<string, SharedLegalEmbeddingSummary>;
  embeddingSummaryReplica: ReplicaState<SharedLegalEmbeddingSummary>;
  listReplica: ReplicaState<SharedLegalDocumentSummary[]>;
  lists: Record<string, SharedLegalDocumentSummary[]>;
}

export const initialState: LegalDocumentState = {
  detail: {},
  detailReplica: createReplicaState(),
  embeddingSummaries: {},
  embeddingSummaryReplica: createReplicaState(),
  lists: {},
  listReplica: createReplicaState(),
};
