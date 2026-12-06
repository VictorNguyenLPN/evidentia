import { createReplicaSlice, recordLens } from '@/libs/replica';
import { legalDocumentService } from '@/services/legalDocument';
import type { SharedLegalDocument, SharedLegalDocumentSummary } from '@/types/legalDocument';

import { initialState, type LegalDocumentState } from './initialState';
import { legalDetailResource, legalListResource } from './projection';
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

  useFetchList = () => this.#list.useSync({});
  useFetchDetail = (id?: string) => this.#detail.useSync(id ? { id } : null);
  reset = () => {
    void this.#list.clear();
    void this.#detail.clear();
    useLegalDocumentStore.setState(initialState);
  };
}

export const legalDocumentActions = new LegalDocumentActions();
