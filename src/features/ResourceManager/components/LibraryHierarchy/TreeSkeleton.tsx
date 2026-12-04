'use client';

import { createStaticStyles, Flexbox, Skeleton } from '@lobehub/ui';
import { memo } from 'react';

import { densityVars } from '@/styles/densityVars';

const styles = createStaticStyles(({ css }) => ({
  container: css`
    display: flex;
    gap: 6px;
    align-items: center;

    height: ${densityVars.rowHeight};
    padding-block: 4px;
    padding-inline: 8px;
    border-radius: ${densityVars.radius};
  `,
}));

const SKELETON_WIDTHS = ['52%', '68%', '45%', '62%', '56%', '48%'] as const;

interface TreeSkeletonItemProps {
  opacity?: number;
  width: string;
}

const TreeSkeletonItem = memo<TreeSkeletonItemProps>(({ opacity = 1, width }) => {
  return (
    <Flexbox horizontal className={styles.container} style={{ opacity }}>
      <Skeleton
        style={{
          flex: 'none',
          height: 16,
          width: 16,
        }}
      />
      <Skeleton height={16} width={width} />
    </Flexbox>
  );
});

TreeSkeletonItem.displayName = 'TreeSkeletonItem';

interface TreeSkeletonProps {
  /** Number of placeholder rows; defaults to a full sidebar's worth. */
  count?: number;
}

const TreeSkeleton = ({ count = 6 }: TreeSkeletonProps) => {
  // Calculate opacity gradient from 100% to 20%
  const getOpacity = (index: number) => (count > 1 ? 1 - (index / (count - 1)) * 0.8 : 1);

  return (
    <Flexbox gap={2}>
      {Array.from({ length: count }).map((_, i) => (
        <TreeSkeletonItem
          key={i}
          opacity={getOpacity(i)}
          width={SKELETON_WIDTHS[i % SKELETON_WIDTHS.length]}
        />
      ))}
    </Flexbox>
  );
};

export { TreeSkeleton };
