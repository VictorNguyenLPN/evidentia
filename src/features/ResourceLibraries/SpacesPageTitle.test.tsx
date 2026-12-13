import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SpacesPageTitle } from './SpacesPageTitle';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: () => 'Rename' }),
}));

describe('Space page title', () => {
  it('renames from the header and restores keyboard focus', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(<SpacesPageTitle title="Original page" onRename={onRename} />);

    const button = screen.getByRole('button', { name: 'Original page' });
    button.focus();
    await user.keyboard('{Enter}');
    const input = screen.getByRole('textbox', { name: 'Rename' });
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Original page');
    await user.clear(input);
    await user.type(input, ' New file name {Enter}');

    expect(onRename).toHaveBeenCalledExactlyOnceWith('New file name');
    expect(screen.getByRole('button', { name: 'Original page' })).toHaveFocus();
  });

  it('commits on blur and cancels on Escape', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(<SpacesPageTitle title="Original page" onRename={onRename} />);

    await user.click(screen.getByRole('button', { name: 'Original page' }));
    await user.keyboard('Discarded{Escape}');
    expect(onRename).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Original page' }));
    const input = screen.getByRole('textbox', { name: 'Rename' });
    await user.clear(input);
    await user.type(input, 'Rename on blur');
    await user.tab();
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Rename on blur');
  });

  it('shows a read-only label when the viewer cannot rename', async () => {
    render(<SpacesPageTitle title="Shared page" />);

    const label = screen.getByText('Shared page');
    await userEvent.setup().click(label);
    expect(label).toHaveAttribute('title', 'Shared page');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
