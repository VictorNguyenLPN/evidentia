export type PublicLawDialogueMessage = {
  content: string;
  role: 'user' | 'assistant';
  webSearchReceipt?: string;
};

/** Take the raw dialogue before file, memory, tool and project context injection. */
export const getPublicLawDialogue = (messages: unknown): PublicLawDialogueMessage[] => {
  if (!Array.isArray(messages)) return [];
  const lastUserIndex = messages.findLastIndex((message) => message?.role === 'user');
  const current = messages[lastUserIndex]?.content;
  if (typeof current !== 'string' || !current.trim()) return [];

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
            ...(message === messages[lastUserIndex] &&
              typeof receipt === 'string' && {
                webSearchReceipt: receipt,
              }),
          },
        ]
      : [];
  });
};
