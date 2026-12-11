import { matchRoutes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { resolveDocsSection } from '@/features/ResourceHome/paths';
import { resourceRoute } from '@/spa/router/resourceRoutes';

describe('shared-law navigation', () => {
  it('matches catalogue/detail and keeps the same sidebar section active', () => {
    for (const path of [
      '/resource/public',
      '/resource/public/source-law-id',
      '/resource/laws/source-law-id',
    ]) {
      const matches = matchRoutes([resourceRoute], path);
      expect(matches).not.toBeNull();
      expect(resolveDocsSection(path)).toBe('laws');
    }
    expect(
      matchRoutes([resourceRoute], '/resource/public/source-law-id')?.at(-1)?.params.lawId,
    ).toBe('source-law-id');
    expect(resolveDocsSection('/workspace-slug/resource/public/source-law-id')).toBe('laws');
  });

  it('matches the library overview at the resource index', () => {
    expect(matchRoutes([resourceRoute], '/resource')?.at(-1)?.route.index).toBe(true);
  });

  it.each([
    ['/resource/overview', 'overview'],
    ['/resource/public', 'public/:lawId?'],
    ['/resource/private', 'private'],
    ['/resource/private/manage', 'private/manage'],
  ])('matches the dedicated route at %s', (url, path) => {
    expect(matchRoutes([resourceRoute], url)?.at(-1)?.route.path).toBe(path);
  });
});
