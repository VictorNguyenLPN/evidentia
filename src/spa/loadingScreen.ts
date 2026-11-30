export const LOADING_SCREEN_ID = 'loading-screen';

let holdCount = 0;
let pendingRemoval = false;

/**
 * Keeps the static `#loading-screen` mounted while an initial Suspense boundary
 * (such as the root Web main layout chunk) is still loading. If removal was
 * requested while held, the overlay is removed as soon as the last holder
 * unmounts in the same commit that mounts the real UI.
 */
export const holdStaticLoadingScreen = (): (() => void) => {
  holdCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    holdCount = Math.max(0, holdCount - 1);
    if (holdCount === 0 && pendingRemoval) {
      pendingRemoval = false;
      document.getElementById(LOADING_SCREEN_ID)?.remove();
    }
  };
};

export const removeStaticLoadingScreen = ({ force = false } = {}): void => {
  if (!force && holdCount > 0) {
    pendingRemoval = true;
    return;
  }

  pendingRemoval = false;
  document.getElementById(LOADING_SCREEN_ID)?.remove();
};

/** Test-only reset for static loading screen hold state. */
export const resetStaticLoadingScreenState = (): void => {
  holdCount = 0;
  pendingRemoval = false;
};
