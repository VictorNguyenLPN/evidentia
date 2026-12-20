import { describe, expect, it } from 'vitest';

import { parse, parseFlatList } from './parse';
import type { Message } from './types';

const question: Message = {
  content: 'Question',
  createdAt: 1,
  id: 'u1',
  role: 'user',
  updatedAt: 1,
};
const answer: Message = {
  content: 'A',
  createdAt: 2,
  id: 'a1',
  parentId: 'u1',
  role: 'assistant',
  updatedAt: 2,
};

describe('parseFlatList', () => {
  it('replaces a terminal text chunk while retaining the previous projected history', () => {
    const firstWithUsage: Message = {
      ...answer,
      metadata: { usage: { totalOutputTokens: 1 } },
    };
    const nextQuestion: Message = { ...question, createdAt: 3, id: 'u2', parentId: 'a1' };
    const nextAnswer: Message = { ...answer, createdAt: 4, id: 'a2', parentId: 'u2' };
    const messages = [question, firstWithUsage, nextQuestion, nextAnswer];
    const flatList = parseFlatList(messages);
    const streamed = { ...nextAnswer, content: 'A longer reply', updatedAt: 5 };
    const nextMessages = messages.with(-1, streamed);

    const next = parseFlatList(nextMessages, undefined, { flatList, messages });

    expect(next).toEqual(parse(nextMessages).flatList);
    expect(next[1]).toBe(flatList[1]);
    expect(next.at(-1)).toBe(streamed);
  });

  it('rebuilds the projection when the active branch changes alongside terminal text', () => {
    const alternative = { ...answer, content: 'Different branch', id: 'a2' };
    const messages = [{ ...question, metadata: { activeBranchIndex: 1 } }, answer, alternative];
    const flatList = parseFlatList(messages);
    const nextMessages = [
      { ...question, metadata: { activeBranchIndex: 0 } },
      answer,
      { ...alternative, content: 'Updated alternative' },
    ];

    const next = parseFlatList(nextMessages, undefined, { flatList, messages });

    expect(next).toEqual(parse(nextMessages).flatList);
    expect(next.at(-1)?.id).toBe(answer.id);
  });

  it('rebuilds tool groups and keeps the requested thread scope', () => {
    const messages = [question, { ...answer, threadId: 'active' }];
    const options = { threadId: 'active' };
    const flatList = parseFlatList(messages, options);
    const nextMessages = [
      ...messages.with(-1, {
        ...messages[1],
        tools: [
          { apiName: 'read', arguments: '{}', id: 'call', identifier: 'tool', type: 'builtin' },
        ],
      }),
      { ...answer, id: 'other-answer', threadId: 'other' },
    ];

    const next = parseFlatList(nextMessages, options, { flatList, messages });

    expect(next).toEqual(parse(nextMessages, undefined, options).flatList);
    expect(next.map((message) => message.role)).toEqual(['user', 'assistantGroup']);
  });
});
