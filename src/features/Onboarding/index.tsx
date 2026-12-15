'use client';

import type { ServiceModelSelection } from '@lobechat/types';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

import { BrandTextLoading as Loading } from '@/components/Loading/BrandTextLoading';
import type { ChatApiSource } from '@/const/personalChatApi';
import { OnBoardingContainer } from '@/features/Onboarding/Layout';
import { ChatApiSourceStep, PersonalChatModelStep } from '@/features/Onboarding/steps/ChatApiSteps';
import { FullNameStep } from '@/features/Onboarding/steps/FullNameStep';
import { ResponseLanguageStep } from '@/features/Onboarding/steps/ResponseLanguageStep';
import { ServiceModelsStep } from '@/features/Onboarding/steps/ServiceModelsStep';
import { TelemetryStep } from '@/features/Onboarding/steps/TelemetryStep';
import { useSingleton } from '@/hooks/useSingleton';
import {
  trackOnboardingStepCompleted,
  trackOnboardingStepViewed,
} from '@/services/onboardingMetrics';
import { personalChatApiActions } from '@/store/personalChatApi/store';
import { useUserStore } from '@/store/user';
import { onboardingSelectors, userProfileSelectors } from '@/store/user/selectors';
import {
  clearStaleOnboardingCallbackUrl,
  resolvePostOnboardingTargetUrl,
} from '@/utils/onboardingRedirect';

const COMMON_STEP_TRACKING = {
  1: { flow: 'common', step: 'telemetry', stepIndex: 1 },
  2: { flow: 'common', step: 'response_language', stepIndex: 2 },
} as const;

type SetupStep = 1 | 2 | 3 | 4 | 5;

const resolveStep = (
  requested: string | null,
  commonStepsCompleted: boolean,
  hasName: boolean,
  sourceReady: boolean,
): SetupStep => {
  if (requested === '2') return 2;
  if (!commonStepsCompleted || requested === '1') return 1;
  if (hasName && (requested === '4' || requested === '5')) {
    return requested === '5' && sourceReady ? 5 : 4;
  }
  return 3;
};

const OnboardingPage = () => {
  const isUserStateInit = useUserStore((s) => s.isUserStateInit);
  const commonStepsCompleted = useUserStore(onboardingSelectors.commonStepsCompleted);
  const fullName = useUserStore(userProfileSelectors.fullName);
  const finishOnboarding = useUserStore((s) => s.finishOnboarding);
  const [modelDraft, setModelDraft] = useState<ServiceModelSelection>();
  const [source, setSource] = useState<ChatApiSource>();

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const step = resolveStep(
    searchParams.get('step'),
    commonStepsCompleted,
    !!fullName?.trim(),
    !!source,
  );
  const viewedStepKeys = useSingleton(() => new Set<string>());

  const initialLocation = useSingleton(() => ({
    pathname: location.pathname,
    search: location.search,
  }));
  useEffect(() => {
    clearStaleOnboardingCallbackUrl(initialLocation.pathname, initialLocation.search);
  }, [initialLocation]);

  useEffect(() => {
    if (!isUserStateInit || (step !== 1 && step !== 2)) return;

    const payload = COMMON_STEP_TRACKING[step];
    if (viewedStepKeys.has(payload.step)) return;

    viewedStepKeys.add(payload.step);
    trackOnboardingStepViewed(payload);
  }, [isUserStateInit, step, viewedStepKeys]);

  if (!isUserStateInit) return <Loading debugId="Onboarding/userState" />;

  const goTo = (next: SetupStep) => setSearchParams({ step: String(next) }, { replace: true });
  const complete = async () => {
    if (source === 'system') await personalChatApiActions.setSource({ source });
    await finishOnboarding();
    navigate(resolvePostOnboardingTargetUrl());
  };

  const steps = {
    1: (
      <TelemetryStep
        onNext={() => {
          trackOnboardingStepCompleted(COMMON_STEP_TRACKING[1]);
          goTo(2);
        }}
      />
    ),
    2: (
      <ResponseLanguageStep
        onBack={() => goTo(1)}
        onNext={() => {
          trackOnboardingStepCompleted(COMMON_STEP_TRACKING[2]);
          goTo(3);
        }}
      />
    ),
    3: <FullNameStep onBack={() => goTo(2)} onNext={() => goTo(4)} />,
    4: (
      <ChatApiSourceStep
        setSource={setSource}
        source={source ?? 'system'}
        onBack={() => goTo(3)}
        onNext={() => {
          setSource(source ?? 'system');
          goTo(5);
        }}
      />
    ),
    5:
      source === 'personal' ? (
        <PersonalChatModelStep onBack={() => goTo(4)} onComplete={complete} />
      ) : (
        <ServiceModelsStep
          draft={modelDraft}
          onComplete={complete}
          onBack={(choices) => {
            setModelDraft(choices);
            goTo(4);
          }}
        />
      ),
  };

  return <OnBoardingContainer step={step}>{steps[step]}</OnBoardingContainer>;
};

export { OnboardingPage };
