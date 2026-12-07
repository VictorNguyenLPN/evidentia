import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SignOutButton } from './SignOutButton';

const { logout } = vi.hoisted(() => ({ logout: vi.fn() }));

vi.mock('@/store/user', () => ({
  useUserStore: (selector: (state: { logout: typeof logout }) => unknown) => selector({ logout }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('profile sign out', () => {
  it('waits for logout and prevents duplicate submission', async () => {
    let finish = () => {};
    logout.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    render(<SignOutButton />);

    const button = screen.getByRole('button', { name: 'signout' });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(logout).toHaveBeenCalledOnce();
    finish();
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('shows a failed logout and lets the user try again', async () => {
    logout.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
    render(<SignOutButton />);

    const button = screen.getByRole('button', { name: 'signout' });
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toBeVisible();
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(logout).toHaveBeenCalledTimes(2);
  });
});
