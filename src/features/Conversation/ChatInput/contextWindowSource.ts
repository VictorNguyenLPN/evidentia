import type { UIChatMessage } from '@lobechat/types';

import type { ContextWindowSource } from '@/features/ChatInput/ContextWindowSource';
import type { ContextWindow } from '@/features/ChatInput/store/initialState';

import type { useConversationStoreApi } from '../store';
import { getContextWindow } from './utils';

export const createContextWindowSource = (
  store: ReturnType<typeof useConversationStoreApi>,
  options: Parameters<typeof getContextWindow>[1],
): ContextWindowSource => {
  let previousMessages: UIChatMessage[] | undefined;
  let window: ContextWindow;

  return {
    getSnapshot: () => {
      const { dbMessages } = store.getState();
      if (dbMessages !== previousMessages) {
        window = getContextWindow(dbMessages, options);
        previousMessages = dbMessages;
      }
      return window;
    },
    subscribe: (onChange) =>
      store.subscribe((state, previous) => {
        if (state.dbMessages !== previous.dbMessages) onChange();
      }),
  };
};
