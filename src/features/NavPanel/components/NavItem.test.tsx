import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { NavItem } from './NavItem';

afterEach(() => {
  vi.restoreAllMocks();
});

it('keeps labeled navigation tooltip-free even when its title is truncated', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
  const user = userEvent.setup();
  render(<NavItem title="A long project name" />);
  await user.hover(screen.getByText('A long project name'));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
  });
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(document.querySelector('[data-popup-open]')).toBeNull();
});
