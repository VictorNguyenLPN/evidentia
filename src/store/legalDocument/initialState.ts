import { createReplicaState, type ReplicaState } from '@/libs/replica';
import type {
  SharedLegalCatalogueFacet,
  SharedLegalCataloguePage,
  SharedLegalDocument,
  SharedLegalEmbeddingSummary,
} from '@/types/legalDocument';

export interface LegalDocumentState {
  cataloguePages: Record<string, SharedLegalCataloguePage>;
  catalogueReplica: ReplicaState<SharedLegalCataloguePage>;
  detail: Record<string, SharedLegalDocument>;
  detailReplica: ReplicaState<SharedLegalDocument>;
  embeddingSummaries: Record<string, SharedLegalEmbeddingSummary>;
  embeddingSummaryReplica: ReplicaState<SharedLegalEmbeddingSummary>;
  facets: Record<string, SharedLegalCatalogueFacet[]>;
  facetsReplica: ReplicaState<SharedLegalCatalogueFacet[]>;
}

export const initialState: LegalDocumentState = {
  detail: {},
  detailReplica: createReplicaState(),
  embeddingSummaries: {},
  embeddingSummaryReplica: createReplicaState(),
  cataloguePages: {},
  catalogueReplica: createReplicaState(),
  facets: {},
  facetsReplica: createReplicaState(),
};
