// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChangelogService } from './index';

const RELEASES_URL = 'https://api.github.com/repos/VictorNguyenLPN/evidentia/releases';
const release = {
  body: '## Features\n\n- Added legal document search.',
  draft: false,
  name: 'Evidentia 2.3.6',
  published_at: '2026-12-06T00:00:00Z',
  tag_name: 'v2.3.6',
};

const fetchMock = vi.fn<typeof fetch>();
let service: ChangelogService;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  service = new ChangelogService();
});

afterEach(() => vi.unstubAllGlobals());

describe('Evidentia release changelog', () => {
  it('keeps the published tag as the link target and shows its version in the modal', async () => {
    const beta = { ...release, tag_name: 'evidentia-v0.1.0-beta.2' };
    fetchMock.mockResolvedValue(Response.json([beta, release, { ...release, draft: true }]));

    await expect(service.getChangelogIndex()).resolves.toEqual([
      { date: '2026-12-06', id: beta.tag_name, versionRange: ['0.1.0-beta.2'] },
      { date: '2026-12-06', id: 'v2.3.6', versionRange: ['2.3.6'] },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(`${RELEASES_URL}?per_page=5`, {
      headers: expect.objectContaining({ Accept: 'application/vnd.github+json' }),
      cache: 'no-store',
    });
  });

  it('returns an empty index and no latest id when there are no releases', async () => {
    fetchMock.mockImplementation(async () => Response.json([]));
    await expect(service.getChangelogIndex()).resolves.toEqual([]);
    await expect(service.getLatestChangelogId()).resolves.toBeUndefined();
  });

  it('returns the latest release tag', async () => {
    fetchMock.mockResolvedValue(Response.json([release]));
    await expect(service.getLatestChangelogId()).resolves.toBe('v2.3.6');
  });

  it('loads release Markdown by tag regardless of the UI locale', async () => {
    fetchMock.mockResolvedValue(Response.json(release));
    await expect(service.getPostById('v2.3.6', { locale: 'zh-CN' })).resolves.toEqual({
      content: release.body,
      image: undefined,
      rawTitle: release.name,
      title: release.name,
    });
    expect(fetchMock).toHaveBeenCalledWith(`${RELEASES_URL}/tags/v2.3.6`, expect.any(Object));
  });

  it('encodes tag names and falls back to the tag when the title and body are absent', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ ...release, body: null, name: null, tag_name: 'release/1' }),
    );
    await expect(service.getPostById('release/1')).resolves.toMatchObject({
      content: '',
      title: 'release/1',
    });
    expect(fetchMock).toHaveBeenCalledWith(`${RELEASES_URL}/tags/release%2F1`, expect.any(Object));
  });

  it('returns null for a missing release', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
    await expect(service.getPostById('missing')).resolves.toBeNull();
  });

  it.each([{ draft: true }, { published_at: null }])(
    'hides unpublished releases: %j',
    async (fields) => {
      fetchMock.mockImplementation(async () => Response.json({ ...release, ...fields }));
      await expect(service.getPostById('v2.3.6')).resolves.toBeNull();
    },
  );

  it('propagates GitHub failures instead of reporting an empty changelog', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 403 }));
    await expect(service.getChangelogIndex()).rejects.toThrow('(403)');
    await expect(service.getPostById('v2.3.6')).rejects.toThrow('(403)');
  });

  it('rejects malformed release data', async () => {
    fetchMock.mockResolvedValue(Response.json([{ tag_name: 123 }]));
    await expect(service.getChangelogIndex()).rejects.toThrow();
  });
});
