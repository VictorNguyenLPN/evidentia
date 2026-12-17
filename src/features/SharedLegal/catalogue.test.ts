import { describe, expect, it } from 'vitest';

import {
  catalogueGridPageSize,
  changeCatalogueQuery,
  LEGAL_PAGE_SIZE,
  normalizeLegalDisplay,
  readCatalogueQuery,
  resetCatalogueQuery,
} from './catalogue';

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

  it('validates page numbers and measures only complete rows', () => {
    expect(LEGAL_PAGE_SIZE).toBe(20);
    for (const page of ['0', '-1', '1.5', 'abc', 'Infinity'])
      expect(query(`page=${page}`).page).toBe(1);
    expect(catalogueGridPageSize(439, 212, 16, 4)).toBe(4);
    expect(catalogueGridPageSize(-20, 212, 16, 2)).toBe(2);
    expect(catalogueGridPageSize(440, 212, 16, 4)).toBe(8);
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
