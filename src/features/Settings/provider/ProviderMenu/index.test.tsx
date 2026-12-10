import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProviderMenu } from '.';

const mocks = vi.hoisted(() => ({
  allowed: true,
  create: vi.fn(),
  state: {
    initAiProviderList: true,
    providerSearchKeyword: '',
    useFetchAiProviderList: vi.fn(() => ({ error: undefined, revalidate: vi.fn() })),
  },
}));

vi.mock('@/hooks/usePermission', () => ({
  usePermission: () => ({ allowed: mocks.allowed, reason: 'No permission' }),
}));
vi.mock('@/store/aiInfra/store', () => ({
  useAiInfraStore: (selector: (state: typeof mocks.state) => unknown) => selector(mocks.state),
}));
vi.mock('../features/CreateNewProvider', () => ({ createCreateNewProviderModal: mocks.create }));
vi.mock('./List', () => ({ ProviderList: () => <div>Provider list</div> }));
vi.mock('./SearchResult', () => ({ SearchResult: () => <div>Search results</div> }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key === 'menu.all' ? 'All' : key === 'menu.addCustomProvider' ? 'Custom AI Provider' : key,
  }),
}));

const open = (mobile = false) =>
  render(
    <MemoryRouter initialEntries={['/settings/provider/all']}>
      <ProviderMenu mobile={mobile} />
    </MemoryRouter>,
  );

beforeEach(() => {
  mocks.allowed = true;
  mocks.create.mockClear();
  mocks.state.initAiProviderList = true;
  mocks.state.providerSearchKeyword = '';
});

describe('provider menu', () => {
  it('opens the custom provider form from the catalog with the keyboard', () => {
    open();
    const create = screen.getByRole('button', { name: 'Custom AI Provider' });
    expect(
      screen.getByText('All').compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      create.compareDocumentPosition(screen.getByText('Provider list')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.keyDown(create, { key: 'Enter' });
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it('keeps the create action available while searching on mobile', () => {
    mocks.state.providerSearchKeyword = 'groq';
    open(true);
    expect(screen.getByText('Search results')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Custom AI Provider' }));
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it('blocks creation without provider management permission', () => {
    mocks.allowed = false;
    open();
    const create = screen.getByRole('button', { name: 'Custom AI Provider' });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(create);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
