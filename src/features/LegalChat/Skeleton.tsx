import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';

import { ChatNavigation } from './ChatNavigation';

export const LegalChatSkeleton = () => (
  <>
    <ChatNavigation />
    <ConversationSegmentSkeleton compact />
  </>
);
