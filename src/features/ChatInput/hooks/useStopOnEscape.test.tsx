import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';

import { createStore, Provider } from '../store';
import { useStopOnEscape } from './useStopOnEscape';

const Composer = ({ children }: { children: ReactNode }) => (
  <div {...useStopOnEscape()}>{children}</div>
);

const setupStore = (generating: boolean, loading = false) => {
  const stop = vi.fn();
  const store = createStore({ sendButtonProps: { generating, loading, onStop: vi.fn() } });
  store.setState({ handleStop: stop });
  return { create: () => store, stop };
};

const pressEscape = (target: HTMLElement, options: KeyboardEventInit = {}) => {
  target.focus();
  return fireEvent.keyDown(target, { key: 'Escape', ...options });
};

describe('Escape in a chat composer', () => {
  it('stops only the run belonging to the focused composer', () => {
    const main = setupStore(true);
    const thread = setupStore(true);
    render(
      <Provider createStore={main.create}>
        <Composer>
          <input aria-label="Main chat" />
          <Provider createStore={thread.create}>
            <Composer>
              <input aria-label="Thread chat" />
            </Composer>
          </Provider>
        </Composer>
      </Provider>,
    );

    expect(pressEscape(screen.getByRole('textbox', { name: 'Thread chat' }))).toBe(false);
    expect(thread.stop).toHaveBeenCalledTimes(1);
    expect(main.stop).not.toHaveBeenCalled();

    expect(pressEscape(screen.getByRole('textbox', { name: 'Main chat' }))).toBe(false);
    expect(main.stop).toHaveBeenCalledTimes(1);
    expect(thread.stop).toHaveBeenCalledTimes(1);
  });

  it('lets an idle nested composer and a pending send keep Escape', () => {
    const main = setupStore(true);
    const idle = setupStore(false);
    const pending = setupStore(true, true);
    render(
      <Provider createStore={main.create}>
        <Composer>
          <Provider createStore={idle.create}>
            <Composer>
              <input aria-label="Idle chat" />
            </Composer>
          </Provider>
          <Provider createStore={pending.create}>
            <Composer>
              <input aria-label="Pending send" />
            </Composer>
          </Provider>
        </Composer>
      </Provider>,
    );

    expect(pressEscape(screen.getByRole('textbox', { name: 'Idle chat' }))).toBe(true);
    expect(pressEscape(screen.getByRole('textbox', { name: 'Pending send' }))).toBe(true);
    expect(idle.stop).not.toHaveBeenCalled();
    expect(pending.stop).not.toHaveBeenCalled();
    expect(main.stop).not.toHaveBeenCalled();
  });

  it('leaves Escape to the editor, open menus, and portaled dialogs', () => {
    const chat = setupStore(true);
    const closeHistory = vi.fn((event: React.KeyboardEvent) => event.preventDefault());
    render(
      <Provider createStore={chat.create}>
        <Composer>
          <input aria-label="Editor with open history" onKeyDown={closeHistory} />
          <button aria-expanded="true" aria-haspopup="menu">
            Open menu
          </button>
          {createPortal(<button>Portaled dialog control</button>, document.body)}
        </Composer>
      </Provider>,
    );

    pressEscape(screen.getByRole('textbox', { name: 'Editor with open history' }));
    expect(closeHistory).toHaveBeenCalledTimes(1);
    expect(pressEscape(screen.getByRole('button', { name: 'Open menu' }))).toBe(true);
    expect(pressEscape(screen.getByRole('button', { name: 'Portaled dialog control' }))).toBe(true);
    expect(chat.stop).not.toHaveBeenCalled();
  });

  it('leaves IME composition, modified shortcuts, and held Escape alone', () => {
    const chat = setupStore(true);
    render(
      <Provider createStore={chat.create}>
        <Composer>
          <input aria-label="Chat" />
        </Composer>
      </Provider>,
    );

    const editor = screen.getByRole('textbox', { name: 'Chat' });
    expect(pressEscape(editor, { isComposing: true })).toBe(true);
    expect(pressEscape(editor, { shiftKey: true })).toBe(true);
    expect(pressEscape(editor, { repeat: true })).toBe(true);
    expect(chat.stop).not.toHaveBeenCalled();
  });
});
