import { createReplicaSlice, recordLens } from '@/libs/replica';
import { legalDocumentService } from '@/services/legalDocument';
import type {
  SharedLegalDocument,
  SharedLegalDocumentSummary,
  SharedLegalEmbeddingSummary,
} from '@/types/legalDocument';

import { initialState, type LegalDocumentState } from './initialState';
import {
  legalDetailResource,
  legalEmbeddingSummaryResource,
  legalListResource,
} from './projection';
import { useLegalDocumentStore } from './store';

export class LegalDocumentActions {
  readonly #list = createReplicaSlice(legalListResource, {
    fetcher: () => legalDocumentService.list(),
    get: useLegalDocumentStore.getState,
    set: useLegalDocumentStore.setState,
    stateKey: 'listReplica',
    view: recordLens<LegalDocumentState, SharedLegalDocumentSummary[]>('lists'),
  });
  readonly #detail = createReplicaSlice(legalDetailResource, {
    fetcher: ({ id }) => legalDocumentService.get(id),
    get: useLegalDocumentStore.getState,
    set: useLegalDocumentStore.setState,
    stateKey: 'detailReplica',
    view: recordLens<LegalDocumentState, SharedLegalDocument>('detail'),
  });
  readonly #embeddingSummary = createReplicaSlice(legalEmbeddingSummaryResource, {
    fetcher: () => legalDocumentService.embeddingSummary(),
    get: useLegalDocumentStore.getState,
    set: useLegalDocumentStore.setState,
    stateKey: 'embeddingSummaryReplica',
    view: recordLens<LegalDocumentState, SharedLegalEmbeddingSummary>('embeddingSummaries'),
  });

  useFetchList = () => this.#list.useSync({});
  useFetchEmbeddingSummary = () => this.#embeddingSummary.useSync({});
  refreshEmbeddingSummary = () => this.#embeddingSummary.revalidate();
  useFetchDetail = (id?: string) => this.#detail.useSync(id ? { id } : null);
  fetchDetail = (id: string) => this.#detail.fetch({ id });
  reset = () => {
    void this.#list.clear();
    void this.#detail.clear();
    void this.#embeddingSummary.clear();
    useLegalDocumentStore.setState(initialState);
  };
}

export const legalDocumentActions = new LegalDocumentActions();
