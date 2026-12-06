import type { RouteObject } from 'react-router';

import { dynamicElement, dynamicLayout, ErrorBoundary } from '@/utils/router';

/** Shared onboarding route. */
export const onboardingRoute: RouteObject = {
  children: [
    {
      element: dynamicElement(() => import('@/routes/onboarding'), 'Desktop > Onboarding'),
      index: true,
    },
  ],
  element: dynamicLayout(
    () => import('@/routes/onboarding/_layout'),
    'Desktop > Onboarding > Layout',
  ),
  errorElement: <ErrorBoundary />,
  path: '/onboarding',
};
