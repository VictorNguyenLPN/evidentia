import type { UIChatMessage } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { LIKE_REACTION } from './context';
import { getAnswerMarkdown, getAnswerQuestion, getVisibleAnswerReactions } from './utils';

const message = (id: string, role: UIChatMessage['role'], content = id): UIChatMessage => ({
  content,
  createdAt: 0,
  id,
  role,
  updatedAt: 0,
});

describe('answer actions', () => {
  it('leaves the thumbs-up reaction to the like button when answer actions are present', () => {
    const like = { count: 1, emoji: LIKE_REACTION, users: ['viewer'] };
    const heart = { count: 1, emoji: '❤️', users: ['viewer'] };
    const reactions = [like, heart];

    expect(getVisibleAnswerReactions(reactions, true)).toEqual([heart]);
    expect(getVisibleAnswerReactions(reactions, false)).toEqual(reactions);
    expect(getVisibleAnswerReactions(null, true)).toEqual([]);
  });
  it('uses the parent question of the selected answer even when a newer question is present', () => {
    const first = message('first', 'user');
    const latest = message('latest', 'user');
    const answer = { ...message('reply', 'assistant'), parentId: first.id };
    const messages = [first, answer, latest];
    const getMessage = (id: string) => messages.find((item) => item.id === id);

    expect(getAnswerQuestion(answer, getMessage)).toBe(first);
    expect(getAnswerQuestion({ ...answer, parentId: 'missing' }, getMessage)).toBeUndefined();
    expect(getAnswerQuestion({ ...answer, parentId: answer.id }, getMessage)).toBeUndefined();
  });

  it('copies Markdown from all text steps of the selected answer', () => {
    const answer: UIChatMessage = {
      ...message('reply', 'assistantGroup', ''),
      children: [
        { content: '**First step**', id: 'step-1' },
        { content: '', id: 'tool-call' },
        { content: '- Final step', id: 'step-2' },
      ],
    };

    expect(getAnswerMarkdown(answer)).toBe('**First step**\n\n- Final step');
  });
});
