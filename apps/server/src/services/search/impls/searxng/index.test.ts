// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import { SearXNGClient } from './client';
import { hetongxue } from './fixtures/searXNG';
import { SearXNGImpl } from './index';

vi.mock('@/envs/tools', () => ({
  toolsEnv: {
    SEARXNG_URL: 'https://demo.com',
  },
}));

describe('SearXNGImpl', () => {
  describe('query', () => {
    it('keeps search results with absolute web links', async () => {
      vi.spyOn(SearXNGClient.prototype, 'search').mockResolvedValueOnce(hetongxue);

      const searchImpl = new SearXNGImpl();
      const results = await searchImpl.query('何同学');

      // Assert
      expect(results.results.length).toEqual(43);
    });

    it.each([
      { engines: [], failed: false },
      { engines: [['google', 'CAPTCHA']], failed: true },
    ])(
      'distinguishes a completed empty search from unavailable engines',
      async ({ engines, failed }) => {
        vi.spyOn(SearXNGClient.prototype, 'search').mockResolvedValueOnce({
          ...hetongxue,
          number_of_results: 0,
          results: [],
          unresponsive_engines: engines,
        });

        const result = await new SearXNGImpl().query('PGS. TS. Lê Anh Cường là ai');

        expect(result.results).toEqual([]);
        expect(Boolean(result.errorDetail)).toBe(failed);
      },
    );

    it('drops invalid result links without losing valid sources', async () => {
      const source = hetongxue.results[0];
      vi.spyOn(SearXNGClient.prototype, 'search').mockResolvedValueOnce({
        ...hetongxue,
        results: [
          { ...source, url: 'http:///go/v1/tracking-redirect' },
          { ...source, url: 'https://[malformed' },
          source,
        ],
        unresponsive_engines: [['google', 'Access denied']],
      });

      const { errorDetail, results } = await new SearXNGImpl().query('test query');

      expect(results.map(({ url }) => url)).toEqual([source.url]);
      expect(errorDetail).toBeUndefined();
    });
  });
});
