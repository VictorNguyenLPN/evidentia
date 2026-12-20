import { defineReplica } from '@/libs/replica';
import type { SidebarSearchResult } from '@/services/sidebarSearch';

export const sidebarSearchResource = defineReplica<string, SidebarSearchResult[]>({
  key: (query) => JSON.stringify(query),
  name: 'sidebarSearch',
  persist: { maxEntries: 20 },
  storage: 'memory',
  version: 1,
});
