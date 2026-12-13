import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { RoleModelPicker } from './RoleModelPicker';

const recommended = RECOMMENDED_SERVICE_MODELS.auditor;
const options = vi.hoisted(() => ({
  current: [] as { label: string; title: string; value: string }[],
}));

vi.mock('./ServiceModelForm/useModelCatalog', () => ({
  useModelOptions: () => ({
    groups: [{ options: options.current }],
    parseValue: (value: string) => ({
      model: value.slice('evidentia/'.length),
      provider: 'evidentia',
    }),
  }),
}));

beforeEach(() => {
  options.current = [
    { label: 'Gemini', title: 'Gemini', value: `evidentia/${recommended.model}` },
    { label: 'Vision model', title: 'Vision model', value: 'evidentia/vision-model' },
  ];
});

it('searches by model ID and lets the user choose a matching model', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<RoleModelPicker role="auditor" value={recommended} onChange={onChange} />);

  const select = screen.getByRole('combobox', { name: 'serviceModel.role.auditor.title' });
  expect(screen.getAllByRole('combobox')).toHaveLength(1);
  await user.click(select);
  await user.type(await screen.findByRole('textbox'), 'vision-model');
  expect(screen.queryByRole('option', { name: /Gemini/ })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Vision model' }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith({
    model: 'vision-model',
    provider: 'evidentia',
  });
});

it('shows the currently enabled system recommendation when a saved model is no longer enabled', () => {
  render(
    <RoleModelPicker
      role="auditor"
      value={{ model: 'disabled', provider: 'old' }}
      onChange={vi.fn()}
    />,
  );
  const trigger = within(screen.getByRole('combobox'));
  expect(trigger.getByText('Gemini')).toBeVisible();
  expect(trigger.getByText('serviceModel.systemRecommended')).toBeVisible();
});

it('shows the administrator model when the user follows the system recommendation', () => {
  const admin = { model: 'vision-model', provider: 'evidentia' };
  render(
    <RoleModelPicker
      followsRecommendation
      recommendation={admin}
      role="auditor"
      value={recommended}
      onChange={vi.fn()}
    />,
  );
  const trigger = within(screen.getByRole('combobox'));
  expect(trigger.getByText('Vision model')).toBeVisible();
  expect(trigger.getByText('serviceModel.systemRecommended')).toBeVisible();
});

it('has no selectable models before the administrator enables one', () => {
  options.current = [];
  render(<RoleModelPicker role="auditor" value={recommended} onChange={vi.fn()} />);
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(screen.getByText('serviceModel.noEnabledModels')).toBeVisible();
});
