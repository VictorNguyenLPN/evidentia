import { z } from 'zod';

import { FetchCacheTag } from '@/const/cacheControl';
import { type Locales } from '@/locales/resources';
import { type ChangelogIndexItem } from '@/types/changelog';

const RELEASES_URL = 'https://api.github.com/repos/VictorNguyenLPN/evidentia/releases';

const releaseSchema = z.object({
  body: z.string().nullable(),
  draft: z.boolean(),
  name: z.string().nullable(),
  published_at: z.string().datetime().nullable(),
  tag_name: z.string().min(1),
});

export class ChangelogService {
  async getLatestChangelogId() {
    const index = await this.getChangelogIndex();
    return index[0]?.id;
  }

  async getChangelogIndex(): Promise<ChangelogIndexItem[]> {
    const response = await this.fetchReleases('?per_page=5');
    const releases = releaseSchema.array().parse(await response.json());

    return releases.flatMap((release) =>
      release.draft || !release.published_at
        ? []
        : [
            {
              date: release.published_at.slice(0, 10),
              id: release.tag_name,
              versionRange: [release.tag_name.replace(/^v/, '')],
            },
          ],
    );
  }

  async getPostById(id: string, _options?: { locale?: Locales }) {
    const response = await this.fetchReleases(`/tags/${encodeURIComponent(id)}`, true);
    if (response.status === 404) return null;

    const release = releaseSchema.parse(await response.json());
    if (release.draft || !release.published_at) return null;

    return {
      content: release.body || '',
      image: undefined,
      rawTitle: release.name || release.tag_name,
      title: release.name || release.tag_name,
    };
  }

  private async fetchReleases(path: string, allowMissing = false) {
    const response = await fetch(`${RELEASES_URL}${path}`, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'Evidentia',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      next: { revalidate: 3600, tags: [FetchCacheTag.Changelog] },
    });

    if (!response.ok && !(allowMissing && response.status === 404)) {
      throw new Error(`Failed to fetch Evidentia releases (${response.status})`);
    }

    return response;
  }
}
