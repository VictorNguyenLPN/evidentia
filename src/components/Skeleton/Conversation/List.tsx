'use client';

import { cssVar, Flexbox, Skeleton } from '@lobehub/ui';
import { use } from 'react';

import { CompactConversationContext } from '@/features/Conversation/components/CompactConversationContext';
import { StepStatusBox } from '@/features/Conversation/components/StepStatusBox';
import { useDensity } from '@/styles/density';

/** Avoid importing the skeleton barrel from a component it re-exports. */
import { ArticleSkeleton } from '../Article';
import { SkeletonBar } from '../Bar';
import { ConversationSkeletonContainer } from './Container';
import { ConversationTextLines } from './TextLines';

const CompactTranscriptSkeleton = () => {
  const { compact, tokens } = useDensity();

  return (
    <Flexbox aria-hidden gap={24} width={'100%'}>
      <Flexbox align={'flex-end'}>
        <Flexbox
          height={tokens.lineHeight + (compact ? 12 : 20)}
          justify={'center'}
          paddingInline={16}
          width={'min(55%, 280px)'}
          style={{
            background: cssVar.colorFillTertiary,
            borderRadius: cssVar.borderRadiusLG,
          }}
        >
          <SkeletonBar height={tokens.fontSize - 4} />
        </Flexbox>
      </Flexbox>
      <Flexbox gap={8}>
        <Flexbox height={tokens.lineHeight} justify={'center'}>
          <SkeletonBar height={tokens.fontSize - 4} width={104} />
        </Flexbox>
        <Flexbox gap={4}>
          {['min(60%, 132px)', 'min(70%, 208px)'].map((width) => (
            <Flexbox horizontal align={'center'} gap={6} key={width}>
              <StepStatusBox>
                <SkeletonBar height={10} width={10} />
              </StepStatusBox>
              <SkeletonBar height={tokens.fontSize - 4} width={width} />
            </Flexbox>
          ))}
        </Flexbox>
        <ConversationTextLines widths={['96%', '85%', '92%', '62%']} />
      </Flexbox>
    </Flexbox>
  );
};

const StandardTranscriptSkeleton = () => (
  <>
    <Flexbox gap={8} style={{ paddingLeft: '25%' }} width={'100%'}>
      <Skeleton.Text rows={3} style={{ alignItems: 'flex-end' }} />
    </Flexbox>
    {Array.from({ length: 2 }).map((_, index) => (
      <Flexbox gap={8} key={index} width={'100%'}>
        <ArticleSkeleton avatar={28} rows={0} />
        <Skeleton.Text />
        <Flexbox horizontal gap={8}>
          <Skeleton height={22} radius={4} width={48} />
          <Skeleton height={22} radius={4} width={48} />
        </Flexbox>
      </Flexbox>
    ))}
  </>
);

const ConversationListSkeleton = () => {
  const compactConversation = use(CompactConversationContext);

  return (
    <ConversationSkeletonContainer
      flex={1}
      gap={36}
      height={'100%'}
      padding={12}
      style={{ marginTop: 24 }}
    >
      {compactConversation ? <CompactTranscriptSkeleton /> : <StandardTranscriptSkeleton />}
    </ConversationSkeletonContainer>
  );
};

export { ConversationListSkeleton };
