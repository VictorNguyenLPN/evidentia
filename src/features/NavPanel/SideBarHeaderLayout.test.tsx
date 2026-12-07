import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SideBarHeaderLayout } from './SideBarHeaderLayout';

vi.mock('@/features/HomeSidebar/Header/components/User', () => ({
  User: () => <button>Account menu</button>,
}));
vi.mock('./components/BackButton', () => ({
  BackButton: ({ to }: { to: string }) => <a href={to}>Back</a>,
}));
vi.mock('./ToggleLeftPanelButton', () => ({
  ToggleLeftPanelButton: () => <button>Close sidebar</button>,
}));

describe('SideBarHeaderLayout', () => {
  it('puts the account above the page controls and preserves contextual back navigation', () => {
    const { container } = render(
      <SideBarHeaderLayout
        backTo="/resource"
        left={<button>Switch library</button>}
        right={<button>Favorite library</button>}
      />,
    );

    expect(container.firstElementChild).toContainElement(
      screen.getByRole('button', { name: 'Account menu' }),
    );
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/resource');
    expect(screen.getByRole('button', { name: 'Switch library' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Favorite library' })).toBeVisible();
  });

  it('keeps auxiliary drawer titles and actions in their own header', () => {
    render(
      <SideBarHeaderLayout
        left="All topics"
        right={<button>Close topics</button>}
        showAccount={false}
        showTogglePanelButton={false}
      />,
    );

    expect(screen.getByText('All topics')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Close topics' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
  });
});
