'use client';

import { Grid } from '@lobehub/ui';
import { memo } from 'react';

import { AssistantEmpty } from '@/features/Community/AssistantEmpty';
import { type DiscoverAssistantItem } from '@/types/discover';

import { AssistantItem as Item } from './Item';

export interface AssistantListProps {
  data?: DiscoverAssistantItem[];
  rows?: number;
}

const AssistantList = memo<AssistantListProps>(({ data = [], rows = 3 }) => {
  if (data.length === 0) return <AssistantEmpty />;

  return (
    <Grid rows={rows} width={'100%'}>
      {data.map((item, index) => (
        <Item key={index} {...item} />
      ))}
    </Grid>
  );
});

export { AssistantList };
