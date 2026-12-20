import { createContext } from 'react';

import type { ContextWindow } from './store/initialState';

export interface ContextWindowSource {
  getSnapshot: () => ContextWindow;
  subscribe: (onChange: () => void) => () => void;
}

export const ChatInputContextWindowSource = createContext<ContextWindowSource | undefined>(
  undefined,
);
