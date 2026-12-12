import { describe, expect, it } from 'vitest';

import { buildFilePath, buildPagePath } from './resourcePath';

describe('resource paths', () => {
  it('opens personal items in Spaces', () => {
    expect(buildPagePath('page_abc', null)).toBe('/spaces?item=docs_page_abc');
    expect(buildFilePath('file_abc', null)).toBe('/spaces?item=file_abc');
  });

  it('keeps workspace items in their workspace', () => {
    expect(buildPagePath('docs_abc', 'acme')).toBe('/acme/spaces/pages/docs_abc');
    expect(buildFilePath('file_abc', 'acme')).toBe('/acme/spaces/files/file_abc');
  });
});
