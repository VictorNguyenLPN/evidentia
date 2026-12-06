import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { EmptyNavItem } from './EmptyNavItem';

describe('empty sidebar creation action', () => {
  it('supports clicking, Enter and Space like a button', () => {
    const onClick = vi.fn();
    render(<EmptyNavItem title="Create" onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Create' });
    expect(button).toHaveAttribute('tabindex', '0');
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(button, { key: ' ' });
    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it('does not show hover info for a labeled action', async () => {
    const user = userEvent.setup();
    render(<EmptyNavItem title="Create" onClick={vi.fn()} />);
    await user.hover(screen.getByRole('button', { name: 'Create' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(document.querySelector('[data-popup-open]')).toBeNull();
  });

  it('blocks creation when disabled', () => {
    const onClick = vi.fn();
    render(<EmptyNavItem disabled title="Create" onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Create' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('tabindex', '-1');
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(onClick).not.toHaveBeenCalled();
  });
});
