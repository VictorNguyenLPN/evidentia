'use client';

import { Flexbox } from '@lobehub/ui';

import { NavSectionSkeleton } from '@/components/Skeleton/NavPanel/SideBar';

const TopicListSkeleton = () => (
  <Flexbox aria-busy data-testid={'topic-list-skeleton'}>
    <NavSectionSkeleton hideIcon rows={4} />
  </Flexbox>
);

export { TopicListSkeleton };
