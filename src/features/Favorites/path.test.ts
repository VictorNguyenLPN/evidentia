import { describe, expect, it } from 'vitest';

import { favoriteNavigationPath, toFavoritePath } from './path';

describe('toFavoritePath', () => {
  it('keeps a personal path as is', () => {
    expect(toFavoritePath('/agent/agt_a/tpc_b', null)).toBe('/agent/agt_a/tpc_b');
  });

  it('drops the active workspace slug', () => {
    expect(toFavoritePath('/acme/agent/agt_a/tpc_b', 'acme')).toBe('/agent/agt_a/tpc_b');
    expect(toFavoritePath('/acme', 'acme')).toBe('/');
  });

  it('only strips a whole leading segment', () => {
    expect(toFavoritePath('/acme-labs/page/docs_a', 'acme')).toBe('/acme-labs/page/docs_a');
  });

  it('drops a trailing slash', () => {
    expect(toFavoritePath('/acme/projects/', 'acme')).toBe('/projects');
  });
});

describe('favoriteNavigationPath', () => {
  it.each([
    ['/resource/page/aiBZ4owkrHldSP28', null, '/spaces?item=docs_aiBZ4owkrHldSP28'],
    ['/page/docs_a_b?view=list#text', null, '/spaces?view=list&item=docs_a_b#text'],
    ['/resource/drive/images?file=file_1', null, '/spaces?type=images&item=file_1'],
    ['/resource/page/a_b', 'team', '/spaces/pages/docs_a_b'],
    ['/team/page/a_b/permission', 'team', '/spaces/pages/docs_a_b/permission'],
    ['/public-documents/law1', null, '/public-documents/law1'],
  ])('opens %s in the saved scope', (path, slug, expected) => {
    expect(favoriteNavigationPath({ path: path!, targetId: 'saved', type: 'page' }, slug)).toBe(
      expected,
    );
  });
  it('opens a page from a retired library favorite in the same workspace', () => {
    expect(
      favoriteNavigationPath(
        {
          path: '/resource/library/kb_1?file=docs_saved&view=list#text',
          targetId: 'docs_saved',
          type: 'page',
        },
        'team',
      ),
    ).toBe('/spaces/pages/docs_saved?view=list#text');
  });

  it('opens a file from a retired library favorite in personal Spaces', () => {
    expect(
      favoriteNavigationPath(
        {
          path: '/spaces/libraries/kb_1/file/file_saved',
          targetId: 'file_saved',
          type: 'file',
        },
        null,
      ),
    ).toBe('/spaces?item=file_saved');
  });
});
