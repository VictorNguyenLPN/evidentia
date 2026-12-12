import { Flexbox } from '@lobehub/ui';

import { SkeletonBar } from '@/components/Skeleton/Bar';
import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';
import { PageHeader } from '@/features/NavHeader/PageHeader';

export const LegalChatSkeleton = () => (
  <>
    <PageHeader
      left={
        <Flexbox aria-hidden style={{ marginInlineStart: 8 }}>
          <SkeletonBar height={14} width={120} />
        </Flexbox>
      }
    />
    <ConversationSegmentSkeleton />
  </>
);
