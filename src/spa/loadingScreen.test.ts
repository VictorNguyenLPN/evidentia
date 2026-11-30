import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  holdStaticLoadingScreen,
  LOADING_SCREEN_ID,
  removeStaticLoadingScreen,
  resetStaticLoadingScreenState,
} from './loadingScreen';

const queryLoadingScreen = () => document.getElementById(LOADING_SCREEN_ID);

const seedLoadingScreen = () => {
  const el = document.createElement('div');
  el.id = LOADING_SCREEN_ID;
  document.body.append(el);
};

describe('loadingScreen hold/remove coordination', () => {
  beforeEach(() => {
    resetStaticLoadingScreenState();
    seedLoadingScreen();
  });

  afterEach(() => {
    resetStaticLoadingScreenState();
    queryLoadingScreen()?.remove();
  });

  it('removes #loading-screen immediately when no holder is active', () => {
    removeStaticLoadingScreen();

    expect(queryLoadingScreen()).toBeNull();
  });

  it('defers removal while held and removes #loading-screen on release', () => {
    const release = holdStaticLoadingScreen();

    removeStaticLoadingScreen();
    expect(queryLoadingScreen()).not.toBeNull();

    release();
    expect(queryLoadingScreen()).toBeNull();
  });

  it('waits for all holders before removing and ignores duplicate release calls', () => {
    const releaseFirst = holdStaticLoadingScreen();
    const releaseSecond = holdStaticLoadingScreen();

    removeStaticLoadingScreen();
    expect(queryLoadingScreen()).not.toBeNull();

    releaseFirst();
    releaseFirst();
    expect(queryLoadingScreen()).not.toBeNull();

    releaseSecond();
    expect(queryLoadingScreen()).toBeNull();
  });

  it('removes #loading-screen immediately with force even while held', () => {
    const release = holdStaticLoadingScreen();

    removeStaticLoadingScreen({ force: true });
    expect(queryLoadingScreen()).toBeNull();

    release();
  });
});
