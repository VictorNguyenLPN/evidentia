import { dataSelectors, messageStateSelectors, useConversationStore } from '../../store';
import { useChatMarkdown } from '../useChatMarkdown';

export const useMarkdown = (id: string, disableStreaming = false, content?: string) => {
  const isGenerating = useConversationStore(
    messageStateSelectors.isAssistantGroupItemGenerating(id),
  );
  const search = useConversationStore((s) => dataSelectors.getDbMessageById(id)(s)?.search);

  const markdown = useChatMarkdown({
    citations: search?.citations,
    enableStream: !disableStreaming,
    content,
    id,
    isGenerating,
    legalReferences: search?.publicLaw?.references,
  });
  return { ...markdown, search };
};
