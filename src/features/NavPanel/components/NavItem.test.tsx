import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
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

it('gives a workspace link and its lazy action independent keyboard targets', async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<div>Opened favorite</div>} path="/next" />
        <Route
          path="/"
          element={
            <NavItem
              actions={() => <button onClick={onRemove}>Remove favorite</button>}
              title="Saved page"
              workspaceLink={{ to: '/next' }}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );

  const link = screen.getByRole('link', { name: 'Saved page' });
  await user.tab();
  expect(link).toHaveFocus();
  const action = screen.getByRole('button', { name: 'Remove favorite' });
  expect(link).not.toContainElement(action);
  await user.tab();
  expect(action).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(onRemove).toHaveBeenCalledOnce();
  expect(screen.queryByText('Opened favorite')).toBeNull();

  await user.tab({ shift: true });
  await user.keyboard('{Enter}');
  expect(await screen.findByText('Opened favorite')).toBeVisible();
});
