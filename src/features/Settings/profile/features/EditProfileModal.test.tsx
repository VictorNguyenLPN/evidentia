import { ModalHost } from '@lobehub/ui';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { openEditProfileModal } from './EditProfileModal';

const actions = vi.hoisted(() => ({
  updateAvatar: vi.fn(),
  updateFullName: vi.fn(),
  updateUsername: vi.fn(),
}));

vi.mock('@/features/User/UserAvatar', () => ({ UserAvatar: () => null }));
vi.mock('@/store/user', () => ({
  useUserStore: Object.assign(
    (selector: (state: unknown) => unknown) =>
      selector({ isSignedIn: true, user: { fullName: 'Initial name', username: 'initial' } }),
    { getState: () => actions },
  ),
}));

let modal: ReturnType<typeof openEditProfileModal> | undefined;

beforeEach(() => {
  actions.updateFullName.mockReset().mockResolvedValue(undefined);
  actions.updateUsername.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => modal?.destroy());
});

const edit = async () => {
  const user = userEvent.setup();
  render(<ModalHost />);
  act(() => {
    modal = openEditProfileModal();
  });
  return {
    name: await screen.findByRole('textbox', { name: 'profile.fullName' }),
    user,
    username: screen.getByRole('textbox', { name: 'profile.username' }),
  };
};

it('stages edits until Save and discards a draft on Cancel', async () => {
  const { name, user } = await edit();
  await user.clear(name);
  await user.type(name, 'Draft name');
  await user.tab();
  expect(actions.updateFullName).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'profile.cancel' }));
  expect(actions.updateFullName).not.toHaveBeenCalled();
});

it('reports a taken username and can retry the remaining fields after a partial save', async () => {
  actions.updateUsername.mockRejectedValueOnce(new Error('USERNAME_TAKEN'));
  actions.updateFullName.mockRejectedValueOnce(new Error('network'));
  const { name, user, username } = await edit();
  await user.clear(name);
  await user.type(name, 'Updated name');
  await user.clear(username);
  await user.type(username, 'updated');
  const save = screen.getByRole('button', { name: 'profile.save' });
  await user.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent('profile.usernameDuplicate');
  expect(actions.updateFullName).not.toHaveBeenCalled();

  await user.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent('profile.partialSaveError');
  await user.click(save);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(actions.updateUsername.mock.calls).toEqual([['updated'], ['updated']]);
  expect(actions.updateFullName.mock.calls).toEqual([['Updated name'], ['Updated name']]);
});
