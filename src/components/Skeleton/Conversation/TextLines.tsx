'use client';

import { Flexbox } from '@lobehub/ui';

import { useDensityTokens } from '@/styles/density';

import { SkeletonBar } from '../Bar';

const ConversationTextLines = ({ widths }: { widths: readonly string[] }) => {
  const { fontSize, lineHeight } = useDensityTokens();

  return (
    <Flexbox aria-hidden>
      {widths.map((width) => (
        <Flexbox height={lineHeight} justify={'center'} key={width}>
          <SkeletonBar height={fontSize - 4} width={width} />
        </Flexbox>
      ))}
    </Flexbox>
  );
};

export { ConversationTextLines };
