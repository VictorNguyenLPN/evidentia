import { render, screen } from '@testing-library/react';
import type * as Motion from 'motion/react';
import { MotionConfigContext } from 'motion/react';
import { use } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnimationMode } from '@/types/user/settings';

import { AppearanceMotion } from './AppearanceMotion';

const preference = vi.hoisted(() => ({
  animationMode: 'agile' as AnimationMode,
  reducedMotion: false,
}));

vi.mock('@/store/user', () => ({ useUserStore: () => preference.animationMode }));
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof Motion>()),
  useReducedMotion: () => preference.reducedMotion,
}));

const Probe = () => {
  const { skipAnimations, transition } = use(MotionConfigContext);
  return <output>{JSON.stringify({ skipAnimations, duration: transition?.duration })}</output>;
};

beforeEach(() => {
  preference.animationMode = 'agile';
  preference.reducedMotion = false;
});

describe('global appearance motion', () => {
  it('applies changes to both Motion descendants and the document, then restores on unmount', () => {
    const { rerender, unmount } = render(
      <AppearanceMotion>
        <Probe />
      </AppearanceMotion>,
    );
    expect(screen.getByText('{"skipAnimations":false,"duration":0.15}')).toBeInTheDocument();
    expect(document.documentElement.dataset.animation).toBe('agile');

    preference.animationMode = 'disabled';
    rerender(
      <AppearanceMotion>
        <Probe />
      </AppearanceMotion>,
    );
    expect(screen.getByText('{"skipAnimations":true,"duration":0.15}')).toBeInTheDocument();
    expect(document.documentElement.dataset.animation).toBe('disabled');

    preference.animationMode = 'elegant';
    rerender(
      <AppearanceMotion>
        <Probe />
      </AppearanceMotion>,
    );
    expect(screen.getByText('{"skipAnimations":false,"duration":0.3}')).toBeInTheDocument();
    expect(document.documentElement.dataset.animation).toBe('elegant');
    unmount();
    expect(document.documentElement.dataset.animation).toBeUndefined();
  });

  it('honors reduced-motion accessibility preferences even when animation is enabled', () => {
    preference.reducedMotion = true;
    render(
      <AppearanceMotion>
        <Probe />
      </AppearanceMotion>,
    );
    expect(screen.getByText('{"skipAnimations":true,"duration":0.15}')).toBeInTheDocument();
    expect(document.documentElement.dataset.animation).toBe('disabled');
  });
});
