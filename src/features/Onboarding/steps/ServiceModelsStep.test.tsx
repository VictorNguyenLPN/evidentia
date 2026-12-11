import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import { SERVICE_MODEL_ROLES, type ServiceModelRef, type ServiceModelRole } from '@lobechat/types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { ServiceModelsStep } from './ServiceModelsStep';

const onboardingRoles = SERVICE_MODEL_ROLES.filter((role) => role !== 'decision');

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
    onPendingChange,
    role,
    showRecommendation,
    value,
  }: {
    onChange: (choice: ServiceModelRef) => void;
    onPendingChange: (pending: boolean) => void;
    role: ServiceModelRole;
    showRecommendation?: boolean;
    value: ServiceModelRef;
  }) => (
    <div>
      <output>
        {value.provider}/{value.model}
      </output>
      {showRecommendation !== false && <button>System recommended</button>}
      <button onClick={() => onPendingChange(true)}>Change {role} provider</button>
      <button
        onClick={() => {
          onChange({ model: role, provider: `provider-${role}` });
          onPendingChange(false);
        }}
      >
        Choose {role}
      </button>
    </div>
  ),
}));

beforeEach(() => {
  state.updateServiceModelRoles.mockReset().mockResolvedValue(undefined);
});

it('shows all roles together and saves their provider choices on the only Next button', async () => {
  const onComplete = vi.fn().mockResolvedValue(undefined);
  render(<ServiceModelsStep onBack={vi.fn()} onComplete={onComplete} />);

  expect(screen.getByRole('heading', { name: 'serviceModel.onboarding.title' })).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('System recommended')).not.toBeInTheDocument();
  expect(screen.queryByText('serviceModel.onboarding.skip')).not.toBeInTheDocument();
  for (const role of onboardingRoles) expect(screen.getByText(`Choose ${role}`)).toBeVisible();
  expect(screen.queryByText('Choose decision')).not.toBeInTheDocument();

  fireEvent.click(screen.getByText('Choose orchestrator'));
  fireEvent.click(screen.getByText('Choose executor'));
  fireEvent.click(screen.getByRole('button', { name: 'next' }));

  expect(state.updateServiceModelRoles).toHaveBeenCalledExactlyOnceWith(
    {
      auditor: null,
      embedding: null,
      executor: { model: 'executor', provider: 'provider-executor' },
      flash: null,
      orchestrator: { model: 'orchestrator', provider: 'provider-orchestrator' },
    },
    'personal',
  );
  await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
});

it('prefills Google and retries a failed save through Next', async () => {
  const onComplete = vi.fn().mockResolvedValue(undefined);
  state.updateServiceModelRoles.mockRejectedValueOnce(new Error('offline'));
  render(<ServiceModelsStep onBack={vi.fn()} onComplete={onComplete} />);

  expect(screen.getAllByRole('status').map((output) => output.textContent)).toEqual(
    onboardingRoles.map((role) => `google/${RECOMMENDED_SERVICE_MODELS[role].model}`),
  );
  const next = screen.getByRole('button', { name: 'next' });
  fireEvent.click(next);
  expect(await screen.findByRole('alert')).toHaveTextContent('serviceModel.onboarding.error');
  expect(onComplete).not.toHaveBeenCalled();

  fireEvent.click(next);
  expect(state.updateServiceModelRoles).toHaveBeenLastCalledWith(
    { auditor: null, embedding: null, executor: null, flash: null, orchestrator: null },
    'personal',
  );
  await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
});

it('waits for each changed provider to get a model before enabling Next', () => {
  render(<ServiceModelsStep onBack={vi.fn()} onComplete={vi.fn()} />);

  const next = screen.getByRole('button', { name: 'next' });
  fireEvent.click(screen.getByText('Change orchestrator provider'));
  fireEvent.click(screen.getByText('Change executor provider'));
  expect(next).toBeDisabled();
  fireEvent.click(screen.getByText('Choose orchestrator'));
  expect(next).toBeDisabled();
  fireEvent.click(screen.getByText('Choose executor'));
  expect(next).toBeEnabled();
});
