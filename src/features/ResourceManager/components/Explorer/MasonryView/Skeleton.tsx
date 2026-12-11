import { createStaticStyles, Flexbox, keyframes } from '@lobehub/ui';
import { memo } from 'react';

import { SkeletonBar } from '@/components/Skeleton/Bar';
import { densityVars } from '@/styles/densityVars';

const pulse = keyframes`
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.6;
  }
`;

const styles = createStaticStyles(({ css, cssVar }) => ({
  card: css`
    border-radius: ${cssVar.borderRadiusLG};
    background: ${cssVar.colorFillQuaternary};
    animation: ${pulse} 1.5s ease-in-out infinite;
  `,
  grid: css`
    display: grid;
    gap: 16px;
  `,
}));

interface MasonrySkeletonProps {
  columnCount: number;
}

const MasonryViewSkeleton = memo<MasonrySkeletonProps>(({ columnCount }) => {
  // Generate varying heights for more natural masonry look
  const heights = [180, 220, 200, 190, 240, 210, 200, 230, 180, 220, 210, 190];

  // Calculate number of items based on viewport and column count, minimum 6 items
  const itemCount = Math.max(Math.min(columnCount * 3, 12), 6);

  // Calculate opacity gradient from 100% to 20%
  const getOpacity = (index: number) => 1 - (index / (itemCount - 1)) * 0.8;

  return (
    <div aria-busy style={{ paddingInline: 8 }}>
      <Flexbox horizontal align={'center'} gap={8} style={{ minHeight: densityVars.toolbarHeight }}>
        <SkeletonBar height={16} width={16} />
        <SkeletonBar height={14} width={92} />
      </Flexbox>
      <div
        className={styles.grid}
        style={{
          gridTemplateColumns: `repeat(${columnCount}, 1fr)`,
        }}
      >
        {Array.from({ length: itemCount }).map((_, index) => (
          <div
            className={styles.card}
            key={index}
            style={{
              height: heights[index % heights.length],
              opacity: getOpacity(index),
            }}
          />
        ))}
      </div>
    </div>
  );
});

MasonryViewSkeleton.displayName = 'MasonryViewSkeleton';

export { MasonryViewSkeleton };
