/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { useChatStore } from '@/store/chat';
import { chatPortalSelectors } from '@/store/chat/selectors';

import { Render } from './index';

afterEach(() => useChatStore.getState().clearPortalStack());

it('opens and closes the artifact with a named native toggle', () => {
  render(
    <Render id="msg-fixture" identifier="fixture" title="Test document" type="text/html">
      Preview content
    </Render>,
  );

  const trigger = screen.getByRole('button', { name: 'Test document' });
  expect(trigger.tagName).toBe('BUTTON');
  expect(trigger).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(trigger);
  expect(chatPortalSelectors.artifactIdentifier(useChatStore.getState())).toBe('fixture');
  expect(trigger).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});
