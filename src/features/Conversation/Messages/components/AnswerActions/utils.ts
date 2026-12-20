import { LOADING_FLAT } from '@lobechat/const';
import type { EmojiReaction, UIChatMessage } from '@lobechat/types';

import { flattenExportMessages } from '@/features/ShareModal/flattenExportMessages';

import { LIKE_REACTION } from './context';

export const getVisibleAnswerReactions = (
  reactions: EmojiReaction[] | null | undefined,
  hasAnswerActions: boolean,
) => {
  const items = reactions ?? [];
  return hasAnswerActions ? items.filter(({ emoji }) => emoji !== LIKE_REACTION) : items;
};

export const getAnswerMarkdown = (answer: UIChatMessage) =>
  flattenExportMessages([answer])
    .filter(
      ({ content, role }) =>
        (role === 'assistant' || role === 'assistantGroup' || role === 'supervisor') &&
        content !== LOADING_FLAT &&
        content.trim(),
    )
    .map(({ content }) => content)
    .join('\n\n');

export const getAnswerQuestion = (
  answer: UIChatMessage,
  getMessage: (id: string) => UIChatMessage | undefined,
) => {
  const question = answer.parentId ? getMessage(answer.parentId) : undefined;
  return question?.role === 'user' ? question : undefined;
};
