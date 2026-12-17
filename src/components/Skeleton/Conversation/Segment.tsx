'use client';

import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import {
  compactConversationColumnStyle,
  CompactConversationContext,
} from '@/features/Conversation/components/CompactConversationContext';

import { SkeletonBar } from '../Bar';
import { ConversationSkeletonContainer } from './Container';
import { ConversationListSkeleton } from './List';

const styles = stylex.create({
  compactComposer: { borderRadius: 32, height: 56 },
  composer: {
    overflow: 'hidden',
    height: '106px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: cssVar.colorFill,
    borderRadius: cssVar.borderRadiusLG,
    backgroundColor: cssVar.colorBgElevated,
    backgroundImage: 'none',
    boxShadow: '0 4px 4px color-mix(in srgb, #000 4%, transparent)',
  },
});

const ComposerSkeleton = ({ compact }: { compact: boolean }) => (
  <ConversationSkeletonContainer flex={'none'} paddingBlock={'0 24px'}>
    <Flexbox
      className={stylex.props(styles.composer, compact && styles.compactComposer).className}
      data-testid={'conversation-composer-skeleton'}
    >
      {compact ? (
        <Flexbox horizontal align={'center'} flex={1} gap={12} paddingInline={8}>
          <SkeletonBar height={20} radius={'50%'} width={20} />
          <Flexbox flex={1} style={{ minWidth: 0 }}>
            <SkeletonBar height={12} width={'min(100%, 132px)'} />
          </Flexbox>
          <SkeletonBar height={12} width={'min(28%, 104px)'} />
          <SkeletonBar height={32} radius={'50%'} width={32} />
        </Flexbox>
      ) : (
        <>
          <Flexbox flex={1} paddingBlock={'12px 8px'} paddingInline={12}>
            <SkeletonBar height={14} width={'38%'} />
          </Flexbox>
          <Flexbox
            horizontal
            align={'center'}
            height={40}
            justify={'space-between'}
            paddingInline={8}
          >
            <Flexbox horizontal gap={6}>
              <SkeletonBar height={28} radius={'50%'} width={28} />
              <SkeletonBar height={28} radius={'50%'} width={28} />
            </Flexbox>
            <Flexbox horizontal align={'center'} gap={8}>
              <SkeletonBar height={14} width={104} />
              <SkeletonBar height={32} radius={'50%'} width={32} />
            </Flexbox>
          </Flexbox>
        </>
      )}
    </Flexbox>
  </ConversationSkeletonContainer>
);

const ConversationSegmentSkeleton = ({ compact = false }: { compact?: boolean }) => (
  <Flexbox
    aria-busy
    flex={1}
    height={'100%'}
    style={{ minHeight: 0, overflow: 'hidden', ...(compact && compactConversationColumnStyle) }}
  >
    <CompactConversationContext value={compact}>
      <ConversationListSkeleton />
    </CompactConversationContext>
    <ComposerSkeleton compact={compact} />
  </Flexbox>
);

export { ConversationSegmentSkeleton };
