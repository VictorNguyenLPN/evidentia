import type { KeyboardEvent } from 'react';

import { useStoreApi } from '../store';

export const useStopOnEscape = () => {
  const store = useStoreApi();

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== 'Escape' ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;

    const target = event.target;
    // React portals can bubble through a composer that does not own their focus.
    if (
      !(target instanceof Element) ||
      target.closest('[data-chat-composer]') !== event.currentTarget
    )
      return;
    if (target.closest('[role="menu"], [role="listbox"], [aria-haspopup][aria-expanded="true"]'))
      return;

    const { activeAudioInputMode, handleStop, sendButtonProps } = store.getState();
    if (!sendButtonProps?.generating || sendButtonProps.loading || activeAudioInputMode) return;

    event.preventDefault();
    event.stopPropagation();
    handleStop();
  };

  return { 'data-chat-composer': '', onKeyDown };
};
