import type { UIChatMessage } from '@lobechat/types';
import { shallow } from 'zustand/shallow';

import { buildChatRows } from './chatRows';
import { hoistCompressedGroups } from './compressedGroupOrder';
import { type CompressedHistoryPage, expandCompressedRows } from './compressedHistory';

// The layout uses IDs and message relationships, while each row selects its
// current content from the store. Keep compressed history and custom filters
// sensitive to content, since both can change which rows are visible.
const sameLayoutMessage = (previous: UIChatMessage, next: UIChatMessage) => {
  if (previous === next) return true;
  if (
    previous.role !== next.role ||
    (next.role !== 'assistant' && next.role !== 'assistantGroup' && next.role !== 'supervisor')
  )
    return false;

  const {
    children: oldBlocks,
    content: _oldContent,
    reasoning: _oldReasoning,
    updatedAt: _oldTime,
    ...oldFields
  } = previous;
  const { children, content: _content, reasoning: _reasoning, updatedAt: _time, ...fields } = next;
  if (!shallow(oldFields, fields)) return false;
  if (oldBlocks === children) return true;
  if (!oldBlocks || !children || oldBlocks.length !== children.length) return false;

  return children.every((block, index) => {
    const before = oldBlocks[index];
    if (before === block) return true;
    const { content: _oldContent, reasoning: _oldReasoning, ...oldFields } = before;
    const { content: _content, reasoning: _reasoning, ...fields } = block;
    return shallow(oldFields, fields);
  });
};

const buildLayout = (
  messages: UIChatMessage[],
  pages: Record<string, CompressedHistoryPage>,
  customRenderer: boolean,
  pageable: boolean,
  filter?: (message: UIChatMessage) => boolean,
) => {
  const ordered = hoistCompressedGroups(messages);
  const displayMessages = filter ? ordered.filter(filter) : ordered;
  const { messages: expandedMessages, rows } = expandCompressedRows(
    customRenderer ? displayMessages.map(({ id }) => ({ id })) : buildChatRows(displayMessages),
    displayMessages,
    pages,
    { pageable },
  );
  return {
    displayMessages,
    expandedMessages,
    rowById: new Map(rows.map((row) => [row.id, row])),
    rowIds: rows.map((row) => row.id),
  };
};

export const createChatListLayout = (
  customRenderer: boolean,
  pageable: boolean,
  filter?: (message: UIChatMessage) => boolean,
) => {
  let previousMessages: UIChatMessage[] | undefined;
  let previousPages: Record<string, CompressedHistoryPage> | undefined;
  let layout: ReturnType<typeof buildLayout>;

  return (messages: UIChatMessage[], pages: Record<string, CompressedHistoryPage>) => {
    if (
      previousPages === pages &&
      (previousMessages === messages ||
        (!filter &&
          previousMessages?.length === messages.length &&
          previousMessages.every((message, index) => sameLayoutMessage(message, messages[index]))))
    )
      return layout;

    layout = buildLayout(messages, pages, customRenderer, pageable, filter);
    previousMessages = messages;
    previousPages = pages;
    return layout;
  };
};
