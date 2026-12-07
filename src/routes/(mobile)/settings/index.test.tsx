import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import SettingsIndex from './index';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: () => 'Back to home' }),
}));
vi.mock('@/features/Setting/Footer', () => ({ Footer: () => null }));
vi.mock('@/features/Settings/features/SettingsContent', () => ({
  SettingsContent: () => <h1>Settings profile</h1>,
}));
vi.mock('@/hooks/useQueryParam', () => ({
  parseAsString: { withDefault: vi.fn() },
  useQueryState: () => ['profile'],
}));
vi.mock('./_layout/Header', () => ({ default: () => null }));

describe('mobile /settings', () => {
  it('offers a direct link home before the settings content', () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route element={<SettingsIndex />} path="/settings" />
          <Route element={<h1>Home page</h1>} path="/" />
        </Routes>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Back to home' });
    const settings = screen.getByRole('heading', { name: 'Settings profile' });
    expect(link.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(link);
    expect(screen.getByRole('heading', { name: 'Home page' })).toBeVisible();
  });
});
