import type { SharedLegalCatalogueInput, SharedLegalDocumentSummary } from '@lobechat/types';

import { normalizeSearchText } from '@/utils/normalizeSearchText';

export const catalogueView = (
  documents: SharedLegalDocumentSummary[],
  query: SharedLegalCatalogueInput,
) => {
  const { pageSize } = query;
  const needle = normalizeSearchText(query.q);
  const rows = documents
    .filter(
      (doc) =>
        (!needle ||
          normalizeSearchText(doc.title).includes(needle) ||
          normalizeSearchText(doc.identity).includes(needle)) &&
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
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(query.page, pageCount);
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  return {
    from: rows.length ? start + 1 : 0,
    page,
    pageCount,
    rows,
    to: Math.min(end, rows.length),
  };
};
