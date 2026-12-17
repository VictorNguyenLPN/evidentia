import '@/features/Settings/provider/detail/openai';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import type { ProviderItem } from '@/features/Settings/provider/types';

import AdminProvider from './provider';

vi.mock('@/features/Settings/provider/_layout/Desktop', () => ({
  Layout: ({
    children,
    onProviderSelect,
  }: PropsWithChildren<{ onProviderSelect: (provider: string) => void }>) => (
    <>
      <button onClick={() => onProviderSelect('openai')}>OpenAI</button>
      <button onClick={() => onProviderSelect('azure')}>Azure</button>
      {children}
    </>
  ),
}));

vi.mock('@/features/Settings/provider/detail/azure', () => ({
  Page: () => <h1>Azure settings</h1>,
}));

vi.mock('@/features/Settings/provider/detail/default', () => ({
  ProviderDetail: ({ settings }: ProviderItem) => (
    <>
      <h1>OpenAI settings</h1>
      {settings?.showApiKey && <input aria-label="API key" />}
      {settings?.proxyUrl && <input aria-label="Proxy URL" />}
    </>
  ),
}));

it('shows OpenAI configuration when switching providers in administration', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/provider/azure']}>
      <Routes>
        <Route element={<AdminProvider />} path="/provider/:providerId?" />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByRole('heading', { name: 'Azure settings' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'OpenAI' }));
  expect(await screen.findByRole('heading', { name: 'OpenAI settings' })).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'API key' })).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'Proxy URL' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Azure' }));
  expect(await screen.findByRole('heading', { name: 'Azure settings' })).toBeVisible();
});
