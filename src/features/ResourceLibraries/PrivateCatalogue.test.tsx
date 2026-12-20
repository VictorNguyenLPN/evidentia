import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import type { FavoriteTarget } from '@/features/Favorites';
import type { ResourceItem } from '@/types/resource';

import { PrivateCatalogue } from './PrivateCatalogue';

const mock = vi.hoisted(() => ({ mine: [] as ResourceItem[], shared: [] as ResourceItem[] }));

vi.mock('@/features/Favorites', () => ({
  FavoriteButton: ({ path }: FavoriteTarget) => <button aria-label="Favorite" data-path={path} />,
}));
vi.mock('@/features/ResourceManager/components/Explorer/useCheckTaskStatus', () => ({
  useCheckTaskStatus: vi.fn(),
}));
vi.mock('./usePrivateDocuments', () => ({
  usePrivateDocuments: (_query: string, _category: unknown, view: 'mine' | 'shared') => ({
    documents: mock[view],
    revalidate: vi.fn(),
  }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'en-US' }, t: (key: string) => key }),
}));

const Filters = () => <output data-testid="filters">{useLocation().search}</output>;

beforeEach(() => {
  mock.mine = [];
  mock.shared = [];
});

it('clears a type-only filter and keeps the shared view', async () => {
  render(
    <MemoryRouter initialEntries={['/spaces?view=shared&type=images']}>
      <PrivateCatalogue canEdit actions={<button>Upload</button>} label="Spaces" />
      <Filters />
    </MemoryRouter>,
  );

  expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'sharedLegal.clearFilters' }));
  expect(screen.getByTestId('filters')).toHaveTextContent('?view=shared');
  expect(screen.getByRole('tab', { name: 'libraries.sharedWithMe' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(screen.getByText('libraries.sharedWithMeEmpty')).toBeVisible();
});

it('groups website document actions under the ellipsis and only offers favorite for a shared file', async () => {
  const page: ResourceItem = {
    createdAt: new Date(),
    fileType: 'custom/document',
    id: 'docs_a',
    name: 'Project notes',
    size: 0,
    sourceType: 'document',
    updatedAt: new Date(),
  };
  mock.mine = [page];
  mock.shared = [{ ...page, id: 'file_b', name: 'Shared.pdf', sourceType: 'file', shareId: 'b' }];
  render(
    <MemoryRouter initialEntries={['/spaces']}>
      <PrivateCatalogue canEdit actions={null} label="Spaces" />
    </MemoryRouter>,
  );

  const user = userEvent.setup();
  const table = within(screen.getByRole('table', { name: 'Spaces' }));
  expect(table.queryByRole('button', { name: 'download' })).toBeNull();
  expect(table.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
    'data-path',
    '/spaces?item=docs_a',
  );

  await user.click(table.getByRole('button', { name: 'libraries.actionsFor' }));
  const actions = screen.getAllByRole('menuitem');
  expect(actions.map((action) => action.textContent?.trim())).toEqual([
    'rename',
    'shareButton.label',
    'pageEditor.menu.copyLink',
    'pageList.duplicate',
    'download',
    'delete',
  ]);
  await user.keyboard('{Escape}');

  await user.click(screen.getByRole('tab', { name: 'libraries.sharedWithMe' }));
  expect(screen.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
    'data-path',
    '/share/file/b',
  );
  expect(screen.queryByRole('button', { name: 'download' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'libraries.actionsFor' })).toBeNull();
});
