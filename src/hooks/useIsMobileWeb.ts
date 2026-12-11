import { useSyncExternalStore } from 'react';

import { isDesktop } from '@/const/version';

const query =
  !isDesktop && typeof matchMedia === 'function'
    ? matchMedia('(width < 768px), (pointer: coarse) and (hover: none) and (height < 480px)')
    : undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const getSnapshot = () => query?.matches ?? false;
const subscribe = (listener: () => void) => {
  if (listeners.size === 0) query?.addEventListener('change', notify);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) query?.removeEventListener('change', notify);
  };
};

export const useIsMobileWeb = () => useSyncExternalStore(subscribe, getSnapshot, () => false);
