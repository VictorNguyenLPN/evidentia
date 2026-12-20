/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { registerPendingHotkeyCard } from './pendingHotkeys';

const cleanups: (() => void)[] = [];

const focusTarget = () => {
  const element = document.createElement('div');
  element.tabIndex = 0;
  document.body.append(element);
  cleanups.push(() => element.remove());
  return element;
};

const registerCard = (root: HTMLElement, footer?: HTMLElement) => {
  const onKeyDown = vi.fn((event: KeyboardEvent) => event.preventDefault());
  cleanups.push(
    registerPendingHotkeyCard({
      contains: (node) => root.contains(node) || !!footer?.contains(node),
      onKeyDown,
    }),
  );
  return onKeyDown;
};

const press = (target: HTMLElement, key: string) => {
  target.focus();
  return target.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }),
  );
};

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

describe('pending interaction hotkeys', () => {
  it.each(['Enter', 'Escape'])('leaves %s alone when focus is outside every card', (key) => {
    const first = registerCard(focusTarget());
    const latest = registerCard(focusTarget());

    expect(press(focusTarget(), key)).toBe(true);
    expect(first).not.toHaveBeenCalled();
    expect(latest).not.toHaveBeenCalled();
  });

  it('sends Enter only to the card with focus, including its portaled footer', () => {
    const firstCard = focusTarget();
    const firstFooter = focusTarget();
    const first = registerCard(firstCard, firstFooter);
    const latest = registerCard(focusTarget());

    expect(press(firstCard, 'Enter')).toBe(false);
    expect(press(firstFooter, 'Enter')).toBe(false);
    expect(first).toHaveBeenCalledTimes(2);
    expect(latest).not.toHaveBeenCalled();
  });
});
