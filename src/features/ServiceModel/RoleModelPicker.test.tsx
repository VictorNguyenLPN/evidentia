import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { RoleModelPicker } from './RoleModelPicker';

const visionModel = 'vendor/vision-model';
vi.mock('./ServiceModelForm/useModelCatalog', () => ({
  useModelOptions: () => ({
    groups: ['google', 'openrouter'].map((provider) => ({
      options: [{ title: 'Vision model', value: `${provider}/${visionModel}` }],
    })),
    parseValue: (value: string) => {
      const [provider, ...model] = value.split('/');
      return { model: model.join('/'), provider };
    },
  }),
}));

const modelPicker = () => screen.getByRole('combobox', { name: 'serviceModel.tierPicker' });

it('selects a shared model once even when two providers offer it', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <RoleModelPicker
      role="auditor"
      value={{ model: 'old', provider: 'google' }}
      onChange={onChange}
    />,
  );

  await user.click(modelPicker());
  await user.click(await screen.findByRole('option', { name: 'Vision model' }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith({ model: visionModel, provider: 'evidentia' });
  expect(screen.queryByRole('combobox', { name: 'serviceModel.provider' })).not.toBeInTheDocument();
});

it('lists the recommended model once and keeps following the system as a separate choice', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const value = { model: visionModel, provider: 'evidentia' };
  render(
    <RoleModelPicker recommendation={value} role="auditor" value={value} onChange={onChange} />,
  );

  await user.click(modelPicker());
  expect(await screen.findAllByRole('option', { name: /Vision model/ })).toHaveLength(1);
  await user.click(screen.getByRole('option', { name: 'serviceModel.systemRecommended' }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
});

it('shows the recommended model for a preference that follows the system', () => {
  const value = { model: visionModel, provider: 'evidentia' };
  render(
    <RoleModelPicker
      followsRecommendation
      recommendation={value}
      role="auditor"
      value={value}
      onChange={vi.fn()}
    />,
  );
  expect(within(modelPicker()).getByText('Vision model')).toBeVisible();
  expect(within(modelPicker()).getByText('serviceModel.systemRecommended')).toBeVisible();
});
