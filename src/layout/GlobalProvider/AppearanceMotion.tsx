'use client';

import { MotionConfig, useReducedMotion } from 'motion/react';
import { type PropsWithChildren, useEffect } from 'react';

import { useUserStore } from '@/store/user';
import { userGeneralSettingsSelectors } from '@/store/user/selectors';

export const AppearanceMotion = ({ children }: PropsWithChildren) => {
  const animationMode = useUserStore(userGeneralSettingsSelectors.animationMode) ?? 'agile';
  const reducedMotion = useReducedMotion();
  const disabled = animationMode === 'disabled' || !!reducedMotion;

  useEffect(() => {
    document.documentElement.dataset.animation = disabled ? 'disabled' : animationMode;
    return () => {
      delete document.documentElement.dataset.animation;
    };
  }, [animationMode, disabled]);

  return (
    <MotionConfig
      reducedMotion={'user'}
      skipAnimations={disabled}
      transition={{ duration: animationMode === 'elegant' ? 0.3 : 0.15 }}
    >
      {children}
    </MotionConfig>
  );
};
