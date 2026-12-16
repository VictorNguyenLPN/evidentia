import { describe, expect, it } from 'vitest';

import { getAuditTimeRange, readAuditDate } from './auditDates';

describe('audit date ranges', () => {
  it('filters from local midnight through the whole final day', () => {
    expect(getAuditTimeRange('2025-03-09', '2025-03-09')).toEqual({
      before: new Date(2025, 2, 10).toISOString(),
      from: new Date(2025, 2, 9).toISOString(),
    });
  });

  it('validates calendar dates from a saved link', () => {
    expect(readAuditDate('2024-02-29')).toBe('2024-02-29');
    expect(readAuditDate('2025-02-29')).toBeUndefined();
  });
});
