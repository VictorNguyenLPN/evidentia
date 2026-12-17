import { useSearchParams } from 'react-router';

import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';

import { ChatNavigation } from './ChatNavigation';

export const LegalChatSkeleton = () => {
  const [query] = useSearchParams();

  return (
    <>
      <ChatNavigation />
      <ConversationSegmentSkeleton compact={!query.get('project')} />
    </>
  );
};
