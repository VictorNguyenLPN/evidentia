import { Flexbox, Tag, Text } from '@lobehub/ui';
import type { PropsWithChildren } from 'react';

export const ProviderGridSection = ({
  children,
  count,
  title,
}: PropsWithChildren<{ count: number; title: string }>) => (
  <Flexbox aria-label={title} as="section" gap={24}>
    <Flexbox horizontal align="center" gap={8}>
      <Text strong style={{ fontSize: 18 }}>
        {title}
      </Text>
      <Tag>{count}</Tag>
    </Flexbox>
    {children}
  </Flexbox>
);
