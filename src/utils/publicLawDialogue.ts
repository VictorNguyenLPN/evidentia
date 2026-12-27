import {
  BoundedContextSelectionsSchema,
  type ChatFileItem,
  MAX_TEXT_CONTEXT_ITEMS,
  type PublicLawReference,
  type TextContextSelection,
} from '@lobechat/types';

export type PublicLawDialogueMessage = {
  content: string;
  fileIds?: string[];
  selections?: TextContextSelection[];
  role: 'user' | 'assistant';
  webSearchReceipt?: string;
};

/** Take the raw dialogue before file, memory, tool and project context injection. */
export const getPublicLawDialogue = (messages: unknown): PublicLawDialogueMessage[] => {
  if (!Array.isArray(messages)) return [];
  const lastUserIndex = messages.findLastIndex((message) => message?.role === 'user');
  const current = messages[lastUserIndex]?.content;
  if (typeof current !== 'string' || !current.trim()) return [];
  const latest = messages[lastUserIndex];
  const selections = BoundedContextSelectionsSchema.safeParse(
    latest.metadata?.contextSelections ?? latest.selections,
  ).data?.filter((selection) => selection.source === 'text');
  const fileIds = Array.isArray(latest.fileList)
    ? (latest.fileList as ChatFileItem[])
        .filter((file) => !file?.inaccessible)
        .map((file) => file?.id)
    : latest.fileIds;
  const ids = Array.isArray(fileIds)
    ? [
        ...new Set(
          fileIds.filter((id): id is string => typeof id === 'string' && !!id && id.length <= 256),
        ),
      ].slice(0, MAX_TEXT_CONTEXT_ITEMS)
    : [];

  return messages.slice(Math.max(0, lastUserIndex - 3), lastUserIndex + 1).flatMap((message) => {
    if (message?.role !== 'user' && message?.role !== 'assistant') return [];
    if (typeof message.content !== 'string') return [];
    const content = message.content.slice(0, 1500).trim();
    const receipt = message.metadata?.webSearchReceipt ?? message.webSearchReceipt;
    return content
      ? [
          {
            content,
            role: message.role,
            ...(message === latest && selections?.length && { selections }),
            ...(message === latest && ids.length && { fileIds: ids }),
            ...(message === messages[lastUserIndex] &&
              typeof receipt === 'string' && {
                webSearchReceipt: receipt,
              }),
          },
        ]
      : [];
  });
};

export const attachmentPassage = ({ number, title, excerpts }: PublicLawReference) => ({
  citation: `[${number}](#attachment-${number})`,
  excerpt: excerpts[0],
  title,
});
