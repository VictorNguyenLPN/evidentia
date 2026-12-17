import type { FtsSearchResult } from '@/database/repositories/ftsSearch';
import { lambdaClient } from '@/libs/trpc/client';

import { legalDocumentService } from './legalDocument';

type LocalSearchResult = Extract<FtsSearchResult, { type: 'file' | 'page' | 'topic' }>;

export type SidebarSearchResult = LocalSearchResult | { id: string; title: string; type: 'law' };

const isSidebarResult = (result: FtsSearchResult): result is LocalSearchResult =>
  result.type === 'file' || result.type === 'page' || result.type === 'topic';

export const searchSidebar = async (query: string): Promise<SidebarSearchResult[]> => {
  const limit = 6;
  const [local, laws] = await Promise.all([
    lambdaClient.search.query.query({ includeMarketplace: false, limitPerType: limit, query }),
    legalDocumentService.browse({
      page: 1,
      pageSize: limit,
      q: query,
      sort: 'issued-desc',
      status: '',
      type: '',
    }),
  ]);

  return [
    ...local.filter(isSidebarResult),
    ...laws.rows.map(({ id, title }) => ({ id, title, type: 'law' as const })),
  ];
};
