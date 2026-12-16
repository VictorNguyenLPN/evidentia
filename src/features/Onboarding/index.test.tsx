import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { OnboardingPage } from './index';

const state = vi.hoisted(() => ({
  finishOnboarding: vi.fn(),
  fullName: '',
  isUserStateInit: true,
  setSettings: vi.fn(),
  settings: {} as { general?: { responseLanguage?: string; telemetry?: boolean } },
  updateFullName: vi.fn(),
  updateGeneralConfig: vi.fn(),
  updateServiceModelRoles: vi.fn(),
}));

vi.mock('@/store/user', () => ({
  useUserStore: Object.assign((selector: (s: typeof state) => unknown) => selector(state), {
    getState: () => state,
  }),
}));
vi.mock('@/store/user/selectors', () => ({
  onboardingSelectors: {
    commonStepsCompleted: (s: typeof state) => s.settings.general?.responseLanguage !== undefined,
  },
  userProfileSelectors: { fullName: (s: typeof state) => s.fullName },
}));
vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => false }));
vi.mock('@/features/User/UserPanel/LangButton', () => ({ LangButton: () => null }));
vi.mock('@/features/User/UserPanel/ThemeButton', () => ({ ThemeButton: () => null }));
vi.mock('@/services/onboardingMetrics', () => ({
  trackOnboardingStepCompleted: vi.fn(),
  trackOnboardingStepViewed: vi.fn(),
}));
vi.mock('./components/LobeMessage', () => ({ LobeMessage: () => null }));
vi.mock('@/features/ServiceModel/RoleModelPicker', () => ({
  RoleModelPicker: ({
    onChange,
    role,
    value,
  }: {
    onChange: (ref: { model: string; provider: string }) => void;
    role: string;
    value: { model: string; provider: string };
  }) => (
    <button onClick={() => onChange({ model: 'custom-model', provider: 'custom-provider' })}>
      {role} · {value.provider}
    </button>
  ),
}));
vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string, options?: { current?: number; total?: number }) =>
      key === 'stepProgress' ? `Step ${options?.current} / ${options?.total}` : key,
  }),
}));

const Location = () => {
  const { pathname, search } = useLocation();
  return (
    <div data-testid="location">
      {pathname}
      {search}
    </div>
  );
};

const renderPage = (path = '/onboarding') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <OnboardingPage />
      <Location />
    </MemoryRouter>,
  );

const clickNext = () => fireEvent.click(screen.getByRole('button', { name: 'next' }));
const clickPrevious = () => fireEvent.click(screen.getByRole('button', { name: 'previous' }));

beforeEach(() => {
  state.fullName = '';
  state.settings = {};
  state.finishOnboarding.mockReset().mockResolvedValue(undefined);
  state.updateServiceModelRoles.mockReset().mockResolvedValue(undefined);
  state.updateGeneralConfig.mockReset().mockImplementation(async (general) => {
    state.settings.general = { ...state.settings.general, ...general };
  });
  state.setSettings.mockReset().mockImplementation(async ({ general }) => {
    state.settings.general = { ...state.settings.general, ...general };
  });
  state.updateFullName.mockReset().mockImplementation(async (name) => {
    state.fullName = name;
  });
});

it('shows progress through four steps with managed models', async () => {
  renderPage('/onboarding?callbackUrl=%2Fsettings');

  expect(screen.getByText('Step 1 / 4')).toBeVisible();
  expect(screen.getByRole('button', { name: 'previous' })).toBeDisabled();
  clickNext();
  expect(await screen.findByText('Step 2 / 4')).toBeVisible();
  clickPrevious();
  expect(screen.getByText('Step 1 / 4')).toBeVisible();
  clickNext();
  await screen.findByText('Step 2 / 4');
  expect(screen.getByText('chatUsageMode.balanced.desc')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'chatUsageMode.economy.label' }));
  expect(screen.getByText('chatUsageMode.economy.desc')).toBeVisible();
  clickNext();
  expect(await screen.findByText('Step 3 / 4')).toBeVisible();
  expect(state.setSettings).toHaveBeenCalledWith({
    general: { chatUsageMode: 'economy', responseLanguage: '' },
  });

  expect(screen.getByRole('button', { name: 'next' })).toBeDisabled();
  fireEvent.change(screen.getByPlaceholderText('username.placeholder'), {
    target: { value: 'Ada' },
  });
  clickNext();
  expect(await screen.findByText('Step 4 / 4')).toBeVisible();
  expect(state.finishOnboarding).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'llm · google' }));

  clickPrevious();
  expect(screen.getByText('Step 3 / 4')).toBeVisible();
  expect(screen.getByPlaceholderText('username.placeholder')).toHaveValue('Ada');
  clickNext();
  await screen.findByText('Step 4 / 4');
  expect(await screen.findByRole('button', { name: 'llm · custom-provider' })).toBeVisible();
  clickNext();
  await waitFor(() => expect(state.finishOnboarding).toHaveBeenCalledOnce());
  expect(screen.getByTestId('location')).toHaveTextContent(/^\/settings$/);
  expect(state.updateServiceModelRoles).toHaveBeenCalledWith(
    expect.objectContaining({ llm: { model: 'custom-model', provider: 'custom-provider' } }),
    'personal',
  );
});

it('requires the earlier setup steps even when the model step URL is opened directly', () => {
  renderPage('/onboarding?step=5');
  expect(screen.getByText('Step 1 / 4')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'llm · google' })).not.toBeInTheDocument();
});

it('resumes at name setup when language was already saved', () => {
  state.settings.general = { responseLanguage: '' };
  renderPage();
  expect(screen.getByText('Step 3 / 4')).toBeVisible();
  clickPrevious();
  expect(screen.getByText('Step 2 / 4')).toBeVisible();
});
