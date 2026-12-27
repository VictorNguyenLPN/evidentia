import { sql, type SQLWrapper } from 'drizzle-orm';

// VBPL uses both /12345 and /document-title--12345 for the same source.
export const canonicalLegalSource = (sourceUrl: SQLWrapper, id: SQLWrapper) =>
  sql<string>`coalesce(
    case when ${sourceUrl} ~* '^https?://(www\\.)?vbpl\\.vn/van-ban/chi-tiet/'
      then 'vbpl:' || substring(split_part(split_part(${sourceUrl}, '?', 1), '#', 1) from '(?:/|--)([0-9]+)/*$')
    end,
    ${id}
  )`;
