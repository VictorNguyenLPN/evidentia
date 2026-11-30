'use client';

import { useLayoutEffect } from 'react';

import { holdStaticLoadingScreen } from './loadingScreen';

/**
 * Suspense fallback for the Web root layout: holds `index.html`'s static
 * `#loading-screen` on screen until the main layout finishes loading instead
 * of swapping to a second React loading screen.
 */
const StaticLoadingHold = () => {
  useLayoutEffect(holdStaticLoadingScreen, []);

  return null;
};

StaticLoadingHold.displayName = 'StaticLoadingHold';

export default StaticLoadingHold;
