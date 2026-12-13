import { ModalHost } from '@lobehub/ui';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { InterestsRow } from './InterestsRow';

const mocks = vi.hoisted(() => ({
  interests: [] as string[],
  updateInterests: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { interest: string }) => (values ? `${key} ${values.interest}` : key),
  }),
}));

vi.mock('@/store/user', () => ({
  useUserStore: Object.assign(
    (selector: (state: unknown) => unknown) => selector({ user: { interests: mocks.interests } }),
    { getState: () => ({ updateInterests: mocks.updateInterests }) },
  ),
}));

beforeEach(() => {
  mocks.interests = [];
  mocks.updateInterests.mockReset().mockResolvedValue(undefined);
});

const edit = async () => {
  const user = userEvent.setup();
  render(
    <>
      <InterestsRow />
      <ModalHost />
    </>,
  );
  expect(screen.queryByText('interests.area.criminal-law')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'profile.updateInterests' }));
  await screen.findByRole('dialog');
  return user;
};

it('shows only saved interests in the overview and preserves legacy selections on save', async () => {
  mocks.interests = ['coding', 'writing', 'Custom'];
  const user = await edit();
  const legal = screen.getByRole('button', { name: 'interests.area.criminal-law' });
  expect(screen.getByRole('button', { name: 'interests.area.civil-law' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'interests.area.coding' })).not.toBeInTheDocument();
  await user.click(legal);
  expect(legal).toHaveAttribute('aria-pressed', 'true');
  expect(mocks.updateInterests).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'profile.save' }));
  expect(mocks.updateInterests).toHaveBeenCalledExactlyOnceWith([
    'coding',
    'writing',
    'Custom',
    'criminal-law',
  ]);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('can add a custom interest and cancel the entire draft', async () => {
  const user = await edit();
  await user.type(screen.getByRole('textbox', { name: 'profile.customInterests' }), 'Legal aid');
  await user.click(screen.getByRole('button', { name: 'profile.addInterest' }));
  expect(screen.getByRole('button', { name: 'profile.removeInterest Legal aid' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'profile.cancel' }));
  expect(mocks.updateInterests).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('keeps the staged removal and allows retrying from the dialog after a failed write', async () => {
  mocks.interests = ['coding', 'Custom'];
  mocks.updateInterests.mockRejectedValueOnce(new Error('network'));
  const user = await edit();
  await user.click(
    screen.getByRole('button', { name: 'profile.removeInterest interests.area.coding' }),
  );
  const save = screen.getByRole('button', { name: 'profile.save' });
  await user.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent('profile.saveError');
  await user.click(save);
  expect(mocks.updateInterests.mock.calls).toEqual([[['Custom']], [['Custom']]]);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});
