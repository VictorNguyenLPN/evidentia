import { type UniformSearchResponse } from '@lobechat/types';
import { SEARCH_SEARXNG_NOT_CONFIG } from '@lobechat/types';
import { TRPCError } from '@trpc/server';

import { toolsEnv } from '@/envs/tools';
import { SearXNGClient } from '@/server/services/search/impls/searxng/client';

import { type SearchServiceImpl } from '../types';

/**
 * SearXNG implementation of the search service
 */
export class SearXNGImpl implements SearchServiceImpl {
  async query(
    query: string,
    params?: {
      searchCategories?: string[];
      searchEngines?: string[];
      searchTimeRange?: string;
    },
  ): Promise<UniformSearchResponse> {
    if (!toolsEnv.SEARXNG_URL) {
      throw new TRPCError({ code: 'NOT_IMPLEMENTED', message: SEARCH_SEARXNG_NOT_CONFIG });
    }

    const client = new SearXNGClient(toolsEnv.SEARXNG_URL);

    try {
      let costTime = 0;
      const startAt = Date.now();
      const data = await client.search(query, {
        categories: params?.searchCategories,
        engines: params?.searchEngines,
        time_range: params?.searchTimeRange,
      });
      costTime = Date.now() - startAt;

      const results = data.results.flatMap((item) => {
        // Some engines return hostless redirects such as http:///go/v1/…
        // URL.parse would repair them into links to a host named "go".
        if (!/^https?:\/\/[^/\\\s]/i.test(item.url)) return [];
        const url = URL.parse(item.url);
        if (!url) return [];

        return [
          {
            category: item.category,
            content: item.content!,
            engines: item.engines,
            parsedUrl: url.hostname,
            publishedDate: item.publishedDate || undefined,
            score: item.score,
            thumbnail: item.thumbnail || undefined,
            title: item.title,
            url: item.url,
          },
        ];
      });

      return {
        costTime,
        ...(!results.length &&
          data.unresponsive_engines?.length && {
            errorDetail:
              'SearXNG returned no usable results while search engines were unavailable.',
          }),
        query,
        resultNumbers: data.number_of_results,
        results,
      };
    } catch (e) {
      console.error(e);

      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: (e as Error).message,
      });
    }
  }
}
