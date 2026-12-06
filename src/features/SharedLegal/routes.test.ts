import { matchRoutes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { resolveDocsSection } from '@/features/ResourceHome/paths';
import { resourceRoute } from '@/spa/router/resourceRoutes';

describe('shared-law navigation', () => {
  it('matches catalogue/detail and keeps the same sidebar section active', () => {
    for (const path of ['/resource/laws', '/resource/laws/source-law-id']) {
      const matches = matchRoutes([resourceRoute], path);
      expect(matches).not.toBeNull();
      expect(resolveDocsSection(path)).toBe('laws');
    }
    expect(matchRoutes([resourceRoute], '/resource/laws/source-law-id')?.at(-1)?.params.lawId).toBe(
      'source-law-id',
    );
    expect(resolveDocsSection('/workspace-slug/resource/laws/source-law-id')).toBe('laws');
  });
});
