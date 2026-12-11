import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { RoleModelPicker } from './RoleModelPicker';

const recommended = RECOMMENDED_SERVICE_MODELS.auditor;
const otherModel = { model: 'vision-model', provider: 'google' };

vi.mock('./ServiceModelForm/useModelCatalog', () => ({
  toOptionValue: ({ model, provider }: { model: string; provider: string }) =>
    `${provider}/${model}`,
  useModelName:
    () =>
    ({ model }: { model: string }) =>
      model === 'typesafe/jev-1.13' ? 'Jev 1.13' : 'Gemini 3.8 Flash',
  useModelOptions: () => ({
    groups: [
      {
        options: [
          {
            label: 'Gemini 3.8 Flash',
            title: 'Gemini 3.8 Flash',
            value: 'google/gemini-3.8-flash',
          },
          { label: 'Vision Model', title: 'Vision Model', value: 'google/vision-model' },
        ],
        providerId: 'google',
        providerName: 'Google',
      },
    ],
    parseValue: (value: string) => ({
      model: value.slice(value.indexOf('/') + 1),
      provider: 'google',
    }),
  }),
}));

const getModelSelect = () =>
  screen.getByRole('combobox', {
    name: 'serviceModel.role.auditor.title · serviceModel.tierPicker',
  });

it('shows the recommendation next to the selected model name', () => {
  render(
    <RoleModelPicker followsRecommendation role="auditor" value={recommended} onChange={vi.fn()} />,
  );

  const trigger = within(getModelSelect());
  expect(trigger.getByText('Gemini 3.8 Flash')).toBeVisible();
  expect(trigger.getByText('serviceModel.systemRecommended')).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'serviceModel.systemRecommended' }),
  ).not.toBeInTheDocument();
});

it('lets a saved pin of the same model switch to the system recommendation', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<RoleModelPicker role="auditor" value={recommended} onChange={onChange} />);

  await user.click(getModelSelect());
  const option = await screen.findByRole('option', {
    name: /Gemini 3\.8 Flash.*systemRecommended/,
  });
  await user.click(option);

  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
});

it('lets Decision Model return to OpenRouter even when the enabled catalogue omits OpenRouter', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <RoleModelPicker
      role="decision"
      value={{ model: 'gemini-3.1-flash-lite', provider: 'google' }}
      onChange={onChange}
    />,
  );

  await user.click(
    screen.getByRole('combobox', {
      name: 'serviceModel.role.decision.title · serviceModel.provider',
    }),
  );
  await user.click(await screen.findByRole('option', { name: 'OpenRouter' }));
  expect(screen.getByRole('status')).toHaveTextContent('serviceModel.chooseModelToSave');
  expect(onChange).not.toHaveBeenCalled();
  await user.click(
    screen.getByRole('combobox', {
      name: 'serviceModel.role.decision.title · serviceModel.tierPicker',
    }),
  );
  await user.click(await screen.findByRole('option', { name: /Jev 1\.13.*systemRecommended/ }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
});

it('keeps the model picker without a recommendation control in onboarding', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <RoleModelPicker
      role="auditor"
      showRecommendation={false}
      value={otherModel}
      onChange={onChange}
    />,
  );

  await user.click(getModelSelect());
  expect(screen.queryByText('serviceModel.systemRecommended')).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Gemini 3.8 Flash' }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith(recommended);
});
