import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { MobileNavPanelButton } from './MobileNavPanelButton';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/features/HomeSidebar/Footer', () => ({ Footer: () => null }));

vi.mock('./useNavPanelDrawerContent', () => ({
  useNavPanelDrawerContent: () => <Link to="/">Current conversation</Link>,
}));

describe('MobileNavPanelButton', () => {
  it('starts closed and dismisses the drawer even when choosing the current route', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MobileNavPanelButton />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', { name: 'navPanel.openMenu' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(trigger);
    const drawer = await screen.findByRole('dialog', { name: 'navPanel.title' });
    await user.click(within(drawer).getByRole('link', { name: 'Current conversation' }));
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));

    await user.click(trigger);
    await screen.findByRole('dialog', { name: 'navPanel.title' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
  });
});
