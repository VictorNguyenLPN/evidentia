import { describe, expect, it } from 'vitest';

import type { SharedLegalDocumentSummary } from '@/types/legalDocument';

import {
  catalogueGridPageSize,
  catalogueView,
  changeCatalogueQuery,
  LEGAL_PAGE_SIZE,
  normalizeLegalDisplay,
  readCatalogueQuery,
  resetCatalogueQuery,
} from './catalogue';

const law = (
  id: string,
  patch: Partial<SharedLegalDocumentSummary> = {},
): SharedLegalDocumentSummary => ({
  id,
  title: `Law ${id}`,
  identity: id,
  documentType: 'Luật',
  effectStatus: 'Còn hiệu lực',
  issueDate: '2025-01-01',
  effectDate: '2025-02-01',
  ...patch,
});
const query = (search = '') => readCatalogueQuery(new URLSearchParams(search));

describe('legal catalogue', () => {
  it('validates saved preferences and lets an explicit URL override the saved mode', () => {
    for (const saved of [undefined, null, false, 'list', { view: 'bad', columns: '50' }])
      expect(normalizeLegalDisplay(saved)).toEqual({ view: 'grid', columns: '4' });
    expect(normalizeLegalDisplay({ view: 'list', columns: 'auto' })).toEqual({
      view: 'list',
      columns: 'auto',
    });
    expect(readCatalogueQuery(new URLSearchParams(), 'list').view).toBe('list');
    expect(readCatalogueQuery(new URLSearchParams('view=grid'), 'list').view).toBe('grid');
  });
  it('validates display mode and preserves page when switching modes', () => {
    expect(query().view).toBe('grid');
    expect(query('view=invalid').view).toBe('grid');
    expect(query('view=grid').view).toBe('grid');
    const params = new URLSearchParams('page=3&view=grid&q=law');
    expect(changeCatalogueQuery(params, { view: 'list' }).toString()).toBe(
      'page=3&view=list&q=law',
    );
    expect(resetCatalogueQuery(params).toString()).toBe('view=grid');
  });

  it('finds Vietnamese titles without accents and matches document identities', () => {
    const docs = [law('100/2015/QH13', { title: 'Bộ luật Hình sự' }), law('other')];
    expect(catalogueView(docs, query('q=bo luat hinh su')).rows.map((doc) => doc.id)).toEqual([
      '100/2015/QH13',
    ]);
    expect(catalogueView(docs, query('q=100/2015')).rows).toHaveLength(1);
    expect(catalogueView(docs, query('q=hinh su 100/2015')).rows).toHaveLength(0);
    expect(catalogueView([law('1', { title: 'Đăng ký' })], query('q=dang ky')).rows).toHaveLength(
      1,
    );
  });
  it('combines filters and supports records missing a status or type', () => {
    const docs = [
      law('1'),
      law('2', { documentType: 'Nghị định' }),
      law('3', { effectStatus: null, documentType: null }),
    ];
    expect(
      catalogueView(docs, query('type=Luật&status=Còn hiệu lực')).rows.map((doc) => doc.id),
    ).toEqual(['1']);
    expect(
      catalogueView(docs, query('status=unknown&type=unknown')).rows.map((doc) => doc.id),
    ).toEqual(['3']);
  });
  it('sorts by reported dates with missing dates last, without modifying the store data', () => {
    const docs = [
      law('a', { title: 'A', issueDate: null }),
      law('b', { title: 'B', issueDate: '2026-01-01', effectDate: '2027-01-01' }),
      law('c', { title: 'C', issueDate: '2025-01-01', effectDate: '2028-01-01' }),
    ];
    const before = structuredClone(docs);
    expect(catalogueView(docs, query()).rows.map((doc) => doc.id)).toEqual(['b', 'c', 'a']);
    expect(catalogueView(docs, query('sort=effective-desc')).rows.map((doc) => doc.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
    expect(catalogueView(docs, query('sort=title-asc')).rows.map((doc) => doc.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(docs).toEqual(before);
  });
  it('keeps page bounds and empty counts valid', () => {
    expect(LEGAL_PAGE_SIZE).toBe(20);
    const docs = Array.from({ length: 41 }, (_, index) => law(String(index)));
    expect(catalogueView(docs, query('page=2'))).toMatchObject({ page: 2, from: 21, to: 40 });
    expect(catalogueView(docs, query('page=999'))).toMatchObject({ page: 3, from: 41, to: 41 });
    expect(catalogueView([], query('page=999'))).toMatchObject({ page: 1, from: 0, to: 0 });
    for (const page of ['0', '-1', '1.5', 'abc', 'Infinity'])
      expect(query(`page=${page}`).page).toBe(1);
  });
  it('shows only complete rows and keeps pagination and ranges in sync', () => {
    const docs = Array.from({ length: 41 }, (_, index) => law(String(index)));
    expect(catalogueGridPageSize(439, 212, 16, 4)).toBe(4);
    expect(catalogueGridPageSize(-20, 212, 16, 2)).toBe(2);
    const size = catalogueGridPageSize(440, 212, 16, 4);
    expect(size).toBe(8);
    expect(catalogueView(docs, query('page=2'), size)).toMatchObject({ page: 2, from: 9, to: 16 });
    expect(catalogueView(docs, query('page=9'), size)).toMatchObject({ page: 6, from: 41, to: 41 });
  });
  it('resets pagination when filters change, preserves unrelated URL parameters, and clears filters', () => {
    const params = new URLSearchParams(
      'q=luật&page=4&type=Luật&status=old&sort=title-asc&hl=vi-VN',
    );
    const changed = changeCatalogueQuery(params, { q: 'hình sự' });
    expect(changed.get('page')).toBeNull();
    expect(changed.get('q')).toBe('hình sự');
    expect(params.get('page')).toBe('4');
    expect(changeCatalogueQuery(params, { page: 2 }).get('q')).toBe('luật');
    expect(resetCatalogueQuery(params).toString()).toBe('hl=vi-VN');
    expect(query('sort=invalid').sort).toBe('issued-desc');
  });
});
