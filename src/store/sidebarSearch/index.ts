import { create } from 'zustand';

import {
  createReplicaSlice,
  createReplicaState,
  recordLens,
  type ReplicaState,
} from '@/libs/replica';
import { searchSidebar, type SidebarSearchResult } from '@/services/sidebarSearch';

import { sidebarSearchResource } from './projection';

interface SidebarSearchState {
  replica: ReplicaState<SidebarSearchResult[]>;
  results: Record<string, SidebarSearchResult[]>;
}

export const useSidebarSearchStore = create<SidebarSearchState>()(() => ({
  replica: createReplicaState(),
  results: {},
}));

class SidebarSearchActions {
  readonly #results = createReplicaSlice(sidebarSearchResource, {
    fetcher: searchSidebar,
    get: useSidebarSearchStore.getState,
    set: useSidebarSearchStore.setState,
    stateKey: 'replica',
    view: recordLens<SidebarSearchState, SidebarSearchResult[]>('results'),
  });

  useFetchResults = (query?: string) => this.#results.useSync(query || null);
}

export const sidebarSearchActions = new SidebarSearchActions();
export const sidebarSearchSelectors = {
  results: (query?: string) => (state: SidebarSearchState) =>
    query ? state.results[sidebarSearchResource.key(query)] : undefined,
};
