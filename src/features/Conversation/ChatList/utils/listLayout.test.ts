import type { UIChatMessage } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { createChatListLayout } from './listLayout';
import { resolveMessageDeepLink } from './messageDeepLink';

const msg = (id: string, role: UIChatMessage['role']): UIChatMessage => ({
  content: '',
  createdAt: 1,
  id,
  role,
  updatedAt: 1,
});

describe('createChatListLayout', () => {
  it('keeps the row IDs and continuations stable when a folded reply streams', () => {
    const getLayout = createChatListLayout(false, true);
    const continuation = {
      ...msg('follow-up', 'assistantGroup'),
      children: [{ content: 'Draft', id: 'step' }],
    };
    const pages = {};
    const messages = [
      msg('question', 'user'),
      msg('host', 'assistantGroup'),
      { ...msg('steer', 'user'), metadata: { steer: true } },
      continuation,
    ];
    const before = getLayout(messages, pages);
    const during = getLayout(
      messages.with(-1, {
        ...continuation,
        children: [{ content: 'Draft with more text', id: 'step' }],
        updatedAt: 2,
      }),
      pages,
    );

    expect(during).toBe(before);
    expect(during.rowIds).toEqual(['question', 'host']);
    expect(during.rowById.get('host')?.continuations).toEqual([
      { groupId: 'follow-up', steerUserId: 'steer' },
    ]);

    const changedStep = getLayout(
      messages.with(-1, {
        ...continuation,
        children: [...continuation.children, { content: '', id: 'new-step' }],
      }),
      pages,
    );
    expect(
      resolveMessageDeepLink(changedStep.expandedMessages, changedStep.rowIds, {
        id: 'new-step',
        navigationKey: 'new-step',
      })?.displayMessageId,
    ).toBe('host');
  });

  it('respects a custom renderer and a content-driven filter', () => {
    const getLayout = createChatListLayout(true, false, (message) => !!message.content);
    const answer = msg('reply', 'assistant');
    const pages = {};
    expect(getLayout([answer], pages).rowIds).toEqual([]);
    expect(getLayout([{ ...answer, content: 'Visible once it streams' }], pages).rowIds).toEqual([
      'reply',
    ]);
  });

  it('updates a compressed gap and deep link after paging its older members', () => {
    const getLayout = createChatListLayout(false, true);
    const group = {
      ...msg('compressed', 'compressedGroup'),
      compressedOmittedIds: ['older'],
    };
    const messages = [msg('previous-answer', 'assistant'), group];
    expect(getLayout(messages, {}).rowIds).toEqual([
      'previous-answer',
      'compressed:earlier',
      'compressed',
    ]);

    const after = getLayout(messages, { compressed: { messages: [msg('older', 'user')] } });
    expect(after.rowIds).toEqual(['previous-answer', 'older', 'compressed']);
    expect(
      resolveMessageDeepLink(after.expandedMessages, after.rowIds, {
        id: 'older',
        navigationKey: 'older',
      })?.index,
    ).toBe(1);
  });
});
