'use client';

import { Flexbox } from '@lobehub/ui';
import { type FC } from 'react';
import { memo } from 'react';

import { type ItemCardProps } from './ItemCard';

interface AboutListProps {
  gap?: number;
  ItemRender: FC<ItemCardProps>;
  items: ItemCardProps[];
}

const AboutList = memo<AboutListProps>(({ gap = 24, items, ItemRender }) => (
  <Flexbox horizontal align="center" gap={gap} wrap="wrap">
    {items.map((item) => (
      <ItemRender key={item.value} {...item} />
    ))}
  </Flexbox>
));

export { AboutList };
