import { ModalHost } from '@lobehub/ui';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { openRenameModal } from './index';

let modal: ReturnType<typeof openRenameModal> | undefined;

afterEach(() => {
  act(() => modal?.destroy());
  modal = undefined;
});

it('labels the name field and retries the save in the same modal after an error', async () => {
  const onSave = vi
    .fn<(name: string) => Promise<string | undefined>>()
    .mockResolvedValueOnce('That name already exists')
    .mockResolvedValueOnce(undefined);
  const user = userEvent.setup();
  render(<ModalHost />);
  act(() => {
    modal = openRenameModal({ defaultValue: 'Original', label: 'Project name', onSave });
  });

  const field = await screen.findByRole('textbox', { name: 'Project name' });
  expect(screen.getByRole('heading', { name: 'Project name' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'save' })).toBeDisabled();

  await user.clear(field);
  await user.type(field, '  Updated  ');
  await user.click(screen.getByRole('button', { name: 'save' }));
  expect(await screen.findByText('That name already exists')).toBeVisible();
  expect(field).toHaveValue('  Updated  ');
  await user.click(screen.getByRole('button', { name: 'save' }));
  expect(onSave.mock.calls).toEqual([['Updated'], ['Updated']]);
});

it('allows clearing an automation name while still validating supplied names', async () => {
  const onSave = vi.fn();
  const user = userEvent.setup();
  render(<ModalHost />);
  act(() => {
    modal = openRenameModal({
      allowEmpty: true,
      defaultValue: 'Original',
      label: 'Automation name',
      onSave,
      validate: (name) => (name === '/' ? 'Use a name without slashes' : undefined),
    });
  });

  const field = await screen.findByRole('textbox', { name: 'Automation name' });
  await user.clear(field);
  await user.type(field, '/');
  await user.click(screen.getByRole('button', { name: 'save' }));
  expect(await screen.findByText('Use a name without slashes')).toBeVisible();
  expect(onSave).not.toHaveBeenCalled();

  await user.clear(field);
  await user.click(screen.getByRole('button', { name: 'save' }));
  expect(onSave).toHaveBeenCalledExactlyOnceWith('');
});
