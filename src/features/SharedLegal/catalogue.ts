import type { SharedLegalDocumentSummary } from '@/types/legalDocument';

export const LEGAL_PAGE_SIZE = 20;
const LEGAL_FIRST_LIST_PAGE_SIZE = 3;
export const LEGAL_SORTS = ['issued-desc', 'effective-desc', 'title-asc'] as const;

export const LEGAL_GRID_COLUMNS = ['auto', '1', '2', '3', '4'] as const;
export interface LegalDisplayPreferences {
  columns: (typeof LEGAL_GRID_COLUMNS)[number];
  view: 'list' | 'grid';
}
export const normalizeLegalDisplay = (value: unknown): LegalDisplayPreferences => {
  const saved = value && typeof value === 'object' ? value : {};
  const columns = 'columns' in saved ? saved.columns : undefined;
  return {
    columns: LEGAL_GRID_COLUMNS.find((option) => option === columns) ?? '4',
    view: 'view' in saved && saved.view === 'list' ? 'list' : 'grid',
  };
};

export interface CatalogueQuery {
  page: number;
  q: string;
  sort: (typeof LEGAL_SORTS)[number];
  status: string;
  type: string;
  view: 'list' | 'grid';
}

export const readCatalogueQuery = (
  params: URLSearchParams,
  defaultView: LegalDisplayPreferences['view'] = 'grid',
): CatalogueQuery => {
  const page = Number(params.get('page') ?? 1);
  const sort = params.get('sort');
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    q: params.get('q') ?? '',
    sort: LEGAL_SORTS.find((value) => value === sort) ?? 'issued-desc',
    status: params.get('status') ?? '',
    type: params.get('type') ?? '',
    view:
      params.get('view') === 'list' ? 'list' : params.get('view') === 'grid' ? 'grid' : defaultView,
  };
};

export const changeCatalogueQuery = (params: URLSearchParams, patch: Partial<CatalogueQuery>) => {
  const next = new URLSearchParams(params);
  if (!('page' in patch) && !('view' in patch)) next.delete('page');
  for (const [key, value] of Object.entries(patch)) {
    if (
      value === '' ||
      (key === 'page' && value === 1) ||
      (key === 'sort' && value === 'issued-desc')
    )
      next.delete(key);
    else next.set(key, String(value));
  }
  return next;
};

export const resetCatalogueQuery = (params: URLSearchParams) => {
  const next = new URLSearchParams(params);
  for (const key of ['q', 'type', 'status', 'sort', 'page']) next.delete(key);
  return next;
};

export const searchText = (value: string) =>
  value
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi')
    .replaceAll(/\s+/g, ' ')
    .trim();

export const catalogueGridPageSize = (
  height: number,
  rowHeight: number,
  gap: number,
  columns: number,
) => Math.max(1, Math.floor((height + gap) / (rowHeight + gap))) * columns;

export const catalogueView = (
  documents: SharedLegalDocumentSummary[],
  query: CatalogueQuery,
  pageSize = LEGAL_PAGE_SIZE,
) => {
  const needle = searchText(query.q);
  const rows = documents
    .filter(
      (doc) =>
        (!needle || searchText(`${doc.title} ${doc.identity}`).includes(needle)) &&
        (!query.type ||
          (query.type === 'unknown' ? !doc.documentType : doc.documentType === query.type)) &&
        (!query.status ||
          (query.status === 'unknown' ? !doc.effectStatus : doc.effectStatus === query.status)),
    )
    .sort((a, b) => {
      if (query.sort !== 'title-asc') {
        const field = query.sort === 'effective-desc' ? 'effectDate' : 'issueDate';
        const byDate = (b[field] ?? '').localeCompare(a[field] ?? '');
        if (byDate) return byDate;
      }
      return a.title.localeCompare(b.title, 'vi') || a.id.localeCompare(b.id);
    });
  const firstPageSize = query.view === 'list' ? LEGAL_FIRST_LIST_PAGE_SIZE : pageSize;
  const pageCount = 1 + Math.ceil(Math.max(0, rows.length - firstPageSize) / pageSize);
  const page = Math.min(query.page, pageCount);
  const start = page === 1 ? 0 : firstPageSize + (page - 2) * pageSize;
  const end = start + (page === 1 ? firstPageSize : pageSize);
  return {
    from: rows.length ? start + 1 : 0,
    page,
    pageCount,
    rows,
    to: Math.min(end, rows.length),
  };
};
