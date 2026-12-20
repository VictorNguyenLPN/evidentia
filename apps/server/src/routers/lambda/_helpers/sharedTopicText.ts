import {
  parse,
  partitionAssistantGroupBlocks,
  splitAssistantGroupFinalAnswer,
} from '@lobechat/conversation-flow';
import type { UIChatMessage } from '@lobechat/types';

/** Match the conversation's selected branches, exporting authored answers only. */
export const sharedTopicText = (messages: UIChatMessage[], answerId?: string): string => {
  const sections: string[] = [];
  const append = (role: string, content?: string) => {
    if (content?.trim()) sections.push(`## ${role}\n\n${content}`);
  };

  const collect = (items: UIChatMessage[]) => {
    for (const message of items) {
      if (message.columns) collect(message.columns.flat());
      else if (message.members) collect(message.members);
      else if (message.compressedMessages) collect(parse(message.compressedMessages).flatList);
      else if (message.role === 'user') append('User', message.content);
      else if (
        message.role === 'assistantGroup' ||
        (message.role === 'supervisor' && message.children)
      ) {
        const blocks = message.children;
        // Never fall back to pre-tool narration when a run has no final answer.
        const lastToolIndex = blocks?.findLastIndex((block) => !!block.tools?.length) ?? -1;
        const { segments } = partitionAssistantGroupBlocks(blocks?.slice(lastToolIndex + 1) ?? [], {
          isGenerating: false,
        });
        const { finalSegments } = splitAssistantGroupFinalAnswer(segments);
        const content = finalSegments
          .filter(
            (segment) =>
              segment.kind === 'answer' && !segment.block.error && !segment.block.tools?.length,
          )
          .map((segment) => (segment.kind === 'answer' ? segment.block.content : ''))
          .filter(Boolean)
          .join('\n\n');
        append('Assistant', content);
      } else if (
        (message.role === 'assistant' || message.role === 'supervisor') &&
        !message.tools?.length &&
        !message.error &&
        message.metadata?.scope !== 'sub_agent'
      )
        append('Assistant', message.content);
    }
  };
  const list = parse(messages).flatList;
  if (!answerId) collect(list);
  else {
    const answer = list.find((item) => item.id === answerId);
    if (!answer || !['assistant', 'assistantGroup', 'supervisor'].includes(answer.role)) return '';
    const question = messages.find((item) => item.id === answer?.parentId && item.role === 'user');
    if (!question) return '';

    collect([answer]);
    if (sections.length === 0) return '';
    if (question.content?.trim()) sections.unshift(`## User\n\n${question.content}`);
  }

  return sections.join('\n\n');
};
