/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ConversationResponseActiveContext } from '../ConversationStepDetailsContext';
import { Thinking } from './index';

vi.mock('@/features/Conversation/Markdown', () => ({ MarkdownMessage: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(cleanup);

it('keeps reasoning open through answer streaming and closes it when the response ends', () => {
  const view = (active: boolean, thinking: boolean) => (
    <ConversationResponseActiveContext value={active}>
      <Thinking content={<span>Reasoning details</span>} thinking={thinking} />
    </ConversationResponseActiveContext>
  );
  const { rerender } = render(view(true, true));
  expect(screen.getByRole('button', { name: 'Thinking.thinking' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  rerender(view(true, false));
  const summary = screen.getByRole('button', { name: 'Thinking.thoughtWithDuration' });
  expect(summary).toHaveAttribute('aria-expanded', 'true');

  rerender(view(false, false));
  expect(summary).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(summary);
  expect(summary).toHaveAttribute('aria-expanded', 'true');
});
