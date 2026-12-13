import { useEffect, useId, useSyncExternalStore } from 'react';

/**
 * When several favorite buttons are mounted, the hotkey belongs to the most
 * recently opened surface so a keypress toggles a single favorite.
 */
let owners: string[] = [];
const listeners = new Set<() => void>();

const emit = () => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getOwner = () => owners.at(-1);

export const useOwnsFavoriteHotkey = (): boolean => {
  const id = useId();

  useEffect(() => {
    owners = [...owners, id];
    emit();
    return () => {
      owners = owners.filter((owner) => owner !== id);
      emit();
    };
  }, [id]);

  return useSyncExternalStore(subscribe, getOwner, getOwner) === id;
};
