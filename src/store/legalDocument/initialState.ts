import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type { SharedLegalDocument, SharedLegalDocumentSummary } from '@/types/legalDocument';

export interface LegalDocumentState {
  detail: Record<string, SharedLegalDocument>;
  detailReplica: ReplicaState<SharedLegalDocument>;
  listReplica: ReplicaState<SharedLegalDocumentSummary[]>;
  lists: Record<string, SharedLegalDocumentSummary[]>;
}

export const initialState: LegalDocumentState = {
  detail: {},
  detailReplica: createReplicaState(),
  lists: {},
  listReplica: createReplicaState(),
};
