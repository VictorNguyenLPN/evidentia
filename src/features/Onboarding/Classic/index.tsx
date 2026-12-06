'use client';

import { Flexbox } from '@lobehub/ui';
import { memo, useCallback } from 'react';
import { Navigate, useNavigate } from 'react-router';

import { BrandTextLoading as Loading } from '@/components/Loading/BrandTextLoading';
import { OnBoardingContainer as OnboardingContainer } from '@/features/Onboarding/Layout';
import { FullNameStep } from '@/features/Onboarding/steps/FullNameStep';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useUserStore } from '@/store/user';
import { onboardingSelectors } from '@/store/user/selectors';
import { resolvePostOnboardingTargetUrl } from '@/utils/onboardingRedirect';

const ClassicOnboardingPage = memo(() => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const isUserStateInit = useUserStore((s) => s.isUserStateInit);
  const commonStepsCompleted = useUserStore(onboardingSelectors.commonStepsCompleted);
  const finishOnboarding = useUserStore((s) => s.finishOnboarding);

  const backToResponseLanguageStep = useCallback(() => {
    navigate('/onboarding?step=2', { replace: true });
  }, [navigate]);

  const complete = useCallback(async () => {
    await finishOnboarding();
    navigate(resolvePostOnboardingTargetUrl());
  }, [finishOnboarding, navigate]);

  if (!isUserStateInit) return <Loading debugId="ClassicOnboarding" />;
  if (!commonStepsCompleted) return <Navigate replace to="/onboarding" />;

  return (
    <OnboardingContainer>
      <Flexbox gap={24} paddingInline={isMobile ? 16 : 0} style={{ maxWidth: 600, width: '100%' }}>
        <FullNameStep onBack={backToResponseLanguageStep} onNext={complete} />
      </Flexbox>
    </OnboardingContainer>
  );
});

ClassicOnboardingPage.displayName = 'ClassicOnboardingPage';

export { ClassicOnboardingPage };
