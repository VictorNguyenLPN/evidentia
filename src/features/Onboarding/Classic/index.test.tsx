import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { ClassicOnboardingPage } from './index';

const state = vi.hoisted(() => ({
  isUserStateInit: true,
  commonStepsCompleted: true,
  currentStep: 5,
  finishOnboarding: vi.fn(),
}));
vi.mock('@/store/user', () => ({
  useUserStore: (selector: (s: typeof state) => unknown) => selector(state),
}));
vi.mock('@/store/user/selectors', () => ({
  onboardingSelectors: { commonStepsCompleted: (s: typeof state) => s.commonStepsCompleted },
}));
vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => false }));
vi.mock('@/features/Onboarding/steps/FullNameStep', () => ({
  FullNameStep: ({ onBack, onNext }: { onBack: () => void; onNext: () => void }) => (
    <>
      <button onClick={onBack}>Back</button>
      <button onClick={onNext}>Finish name</button>
    </>
  ),
}));
const Location = () => (
  <div data-testid="location">
    {useLocation().pathname}
    {useLocation().search}
  </div>
);
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/onboarding/classic']}>
      <ClassicOnboardingPage />
      <Location />
    </MemoryRouter>,
  );
beforeEach(() => {
  state.isUserStateInit = true;
  state.commonStepsCompleted = true;
  state.finishOnboarding.mockReset().mockResolvedValue(undefined);
});
it('finishes after the name even for a resumed platform onboarding step', async () => {
  renderPage();
  fireEvent.click(screen.getByText('Finish name'));
  await waitFor(() => expect(state.finishOnboarding).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
  expect(state.currentStep).toBe(5);
});
it('returns to response language setup', () => {
  renderPage();
  fireEvent.click(screen.getByText('Back'));
  expect(screen.getByTestId('location')).toHaveTextContent('/onboarding?step=2');
});
it('requires the shared privacy and language steps', () => {
  state.commonStepsCompleted = false;
  renderPage();
  expect(screen.queryByText('Finish name')).toBeNull();
  expect(screen.getByTestId('location')).toHaveTextContent('/onboarding');
});
