import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import {
  EVIDENTIA_SERVICE_MODEL_ROLES,
  type ServiceModelRef,
  type ServiceModelRole,
} from '@lobechat/types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { ServiceModelsStep } from './ServiceModelsStep';

const onboardingRoles = EVIDENTIA_SERVICE_MODEL_ROLES;

const state = vi.hoisted(() => ({
  settings: {},
  updateServiceModelRoles: vi.fn(),
}));

vi.mock('@/store/user', () => ({
  useUserStore: (selector: (s: typeof state) => unknown) => selector(state),
}));

vi.mock('../components/LobeMessage', () => ({
  LobeMessage: ({ sentences }: { sentences: string[] }) => <h1>{sentences[0]}</h1>,
}));

vi.mock('@/features/ServiceModel/RoleModelPicker', () => ({
  RoleModelPicker: ({
    onChange,
    role,
    showRecommendation,
    value,
  }: {
    onChange: (choice: ServiceModelRef) => void;
    role: ServiceModelRole;
    showRecommendation?: boolean;
    value: ServiceModelRef;
  }) => (
    <div>
      <output>
        {value.provider}/{value.model}
      </output>
      {showRecommendation !== false && <button>System recommended</button>}
      <button onClick={() => onChange({ model: role, provider: 'evidentia' })}>
        Choose {role}
      </button>
    </div>
  ),
}));

beforeEach(() => {
  state.updateServiceModelRoles.mockReset().mockResolvedValue(undefined);
});

it('shows all roles together and saves their model choices on the only Next button', async () => {
  const onComplete = vi.fn().mockResolvedValue(undefined);
  render(<ServiceModelsStep onBack={vi.fn()} onComplete={onComplete} />);

  expect(screen.getByRole('heading', { name: 'serviceModel.onboarding.title' })).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('System recommended')).not.toBeInTheDocument();
  expect(screen.queryByText('serviceModel.onboarding.skip')).not.toBeInTheDocument();
  for (const role of onboardingRoles) expect(screen.getByText(`Choose ${role}`)).toBeVisible();

  fireEvent.click(screen.getByText('Choose llm'));
  fireEvent.click(screen.getByText('Choose decision'));
  fireEvent.click(screen.getByRole('button', { name: 'next' }));

  expect(state.updateServiceModelRoles).toHaveBeenCalledExactlyOnceWith(
    {
      decision: { model: 'decision', provider: 'evidentia' },
      embedding: null,
      flash: null,
      llm: { model: 'llm', provider: 'evidentia' },
    },
    'personal',
  );
  await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
});

it('prefills the role defaults and retries a failed save through Next', async () => {
  const onComplete = vi.fn().mockResolvedValue(undefined);
  state.updateServiceModelRoles.mockRejectedValueOnce(new Error('offline'));
  render(<ServiceModelsStep onBack={vi.fn()} onComplete={onComplete} />);

  expect(screen.getAllByRole('status').map((output) => output.textContent)).toEqual(
    onboardingRoles.map(
      (role) =>
        `${RECOMMENDED_SERVICE_MODELS[role].provider}/${RECOMMENDED_SERVICE_MODELS[role].model}`,
    ),
  );
  const next = screen.getByRole('button', { name: 'next' });
  fireEvent.click(next);
  expect(await screen.findByRole('alert')).toHaveTextContent('serviceModel.onboarding.error');
  expect(onComplete).not.toHaveBeenCalled();

  fireEvent.click(next);
  expect(state.updateServiceModelRoles).toHaveBeenLastCalledWith(
    { decision: null, embedding: null, flash: null, llm: null },
    'personal',
  );
  await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
});
