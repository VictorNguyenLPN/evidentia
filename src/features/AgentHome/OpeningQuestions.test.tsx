import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { OpeningQuestions } from './OpeningQuestions';

const state = vi.hoisted(() => ({
  editor: { focus: vi.fn(), getMarkdownContent: vi.fn(() => '') },
  fillInputMessage: vi.fn(),
  inputMessage: '',
}));

vi.mock('@/features/Conversation/store', () => ({
  contextSelectors: { agentId: () => 'inbox' },
  useConversationStore: (selector: (value: typeof state) => unknown) => selector(state),
  useConversationStoreApi: () => ({ getState: () => state }),
}));
vi.mock('@/features/ResourcePermission/useResourceAccess', () => ({
  useResourceAccess: () => ({ canUseResource: true }),
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (value: unknown) => unknown) => selector({ agentMap: {} }),
}));
vi.mock('@/store/agent/selectors', () => ({
  builtinAgentSelectors: { inboxAgentId: () => 'inbox' },
}));

it('inserts the full suggested question and protects a draft from replacement', () => {
  const prompt = 'How do I verify the effective date of a Vietnamese law?';
  render(<OpeningQuestions landing questions={[{ label: 'Check effective date', prompt }]} />);
  const suggestion = screen.getByRole('button', { name: 'Check effective date' });
  fireEvent.click(suggestion);
  expect(state.fillInputMessage).toHaveBeenCalledExactlyOnceWith(prompt);

  state.editor.getMarkdownContent.mockReturnValue('A question I am already writing');
  fireEvent.click(suggestion);
  expect(state.fillInputMessage).toHaveBeenCalledTimes(1);

  state.inputMessage = 'The debounced copy of my draft';
  state.editor.getMarkdownContent.mockReturnValue('');
  fireEvent.click(suggestion);
  expect(state.fillInputMessage).toHaveBeenCalledTimes(2);
});
