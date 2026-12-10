import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { RoleModelPicker } from './RoleModelPicker';

const recommended = RECOMMENDED_SERVICE_MODELS.auditor;
const otherModel = { model: 'vision-model', provider: 'openrouter' };

vi.mock('./ServiceModelForm/useModelCatalog', () => ({
  toOptionValue: ({ model, provider }: { model: string; provider: string }) =>
    `${provider}/${model}`,
  useModelName: () => () => 'Grok 4.7',
  useModelOptions: () => ({
    groups: [
      {
        options: [
          {
            label: 'Grok 4.7',
            title: 'Grok 4.7',
            value: 'openrouter/x-ai/grok-4.7',
          },
          { label: 'Vision Model', title: 'Vision Model', value: 'openrouter/vision-model' },
        ],
        providerId: 'openrouter',
        providerName: 'OpenRouter',
      },
    ],
    parseValue: (value: string) => ({
      model: value.slice(value.indexOf('/') + 1),
      provider: 'openrouter',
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
  expect(trigger.getByText('Grok 4.7')).toBeVisible();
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
    name: /Grok 4\.7.*systemRecommended/,
  });
  await user.click(option);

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
  await user.click(await screen.findByRole('option', { name: 'Grok 4.7' }));

  expect(onChange).toHaveBeenCalledExactlyOnceWith(recommended);
});
