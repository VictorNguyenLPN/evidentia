import { createReplicaSlice, recordLens } from '@/libs/replica';
import { legalDocumentService } from '@/services/legalDocument';
import type {
  SharedLegalCatalogueFacet,
  SharedLegalCatalogueInput,
  SharedLegalCataloguePage,
  SharedLegalDocument,
  SharedLegalEmbeddingSummary,
  SharedLegalTextSearchInput,
  SharedLegalTextSearchResult,
} from '@/types/legalDocument';

import { initialState, type LegalDocumentState } from './initialState';
import {
  legalCatalogueResource,
  legalDetailResource,
  legalEmbeddingSummaryResource,
  legalFacetsResource,
  legalTextSearchResource,
} from './projection';
import { useLegalDocumentStore } from './store';

export class LegalDocumentActions {
  readonly #catalogue = createReplicaSlice(legalCatalogueResource, {
    fetcher: legalDocumentService.browse,
    get: useLegalDocumentStore.getState,
    set: useLegalDocumentStore.setState,
    stateKey: 'catalogueReplica',
    view: recordLens<LegalDocumentState, SharedLegalCataloguePage>('cataloguePages'),
  });
  readonly #facets = createReplicaSlice(legalFacetsResource, {
    fetcher: () => legalDocumentService.facets(),
    get: useLegalDocumentStore.getState,
    set: useLegalDocumentStore.setState,
    stateKey: 'facetsReplica',
    view: recordLens<LegalDocumentState, SharedLegalCatalogueFacet[]>('facets'),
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
  readonly #textSearch = createReplicaSlice(legalTextSearchResource, {
    fetcher: (input) => legalDocumentService.searchText(input),
    get: useLegalDocumentStore.getState,
    set: useLegalDocumentStore.setState,
    stateKey: 'textSearchReplica',
    view: recordLens<LegalDocumentState, SharedLegalTextSearchResult>('textSearches'),
  });

  useCatalogue = (input: SharedLegalCatalogueInput) => this.#catalogue.useSync(input);
  useFacets = (enabled: boolean) => this.#facets.useSync(enabled ? {} : null);
  useTextSearch = (input: SharedLegalTextSearchInput | null) => this.#textSearch.useSync(input);
  useFetchEmbeddingSummary = () => this.#embeddingSummary.useSync({});
  refreshEmbeddingSummary = () => this.#embeddingSummary.revalidate();
  useFetchDetail = (id?: string) => this.#detail.useSync(id ? { id } : null);
  fetchDetail = (id: string) => this.#detail.fetch({ id });
  reset = () => {
    void this.#catalogue.clear();
    void this.#facets.clear();
    void this.#detail.clear();
    void this.#embeddingSummary.clear();
    void this.#textSearch.clear();
    useLegalDocumentStore.setState(initialState);
  };
}

export const legalDocumentActions = new LegalDocumentActions();
