import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { SkeletonBar } from '@/components/Skeleton/Bar';
import { FavoriteButton } from '@/features/Favorites';
import type { FavoriteTarget } from '@/features/Favorites/useFavoriteToggle';
import { PageHeader } from '@/features/NavHeader/PageHeader';
import { formatPageEditorInfoTime } from '@/features/PageEditor/formatPageEditorInfoTime';

const styles = stylex.create({
  details: {
    alignItems: { default: 'baseline', [media.md]: 'stretch' },
    display: 'flex',
    flexDirection: { default: 'row', [media.md]: 'column' },
    gap: { default: 8, [media.md]: 1 },
    lineHeight: 1.25,
    minWidth: 0,
  },
  detailsWithTitleControl: {
    alignItems: { default: 'center', [media.md]: 'flex-start' },
  },
  title: {
    fontWeight: 500,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  updated: {
    color: cssVar.colorTextSecondary,
    flexShrink: 0,
    fontSize: 11,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

export const LibraryItemHeader = ({
  favorite,
  right,
  title,
  updateStatus,
  updatedAt,
}: {
  favorite?: FavoriteTarget;
  right?: ReactNode;
  title: string | ReactElement;
  updateStatus?: ReactNode;
  updatedAt?: Date | string | null;
}) => {
  const { i18n, t } = useTranslation('file');
  const updateTime = formatPageEditorInfoTime(updatedAt, i18n?.resolvedLanguage || i18n?.language);

  return (
    <PageHeader
      right={right}
      left={
        <Flexbox horizontal align="center" gap={4} style={{ minWidth: 0 }}>
          {favorite && (
            <Flexbox flex="none">
              <FavoriteButton {...favorite} />
            </Flexbox>
          )}
          <div
            {...stylex.props(
              styles.details,
              typeof title !== 'string' && styles.detailsWithTitleControl,
            )}
          >
            {typeof title === 'string' ? (
              <span title={title} {...stylex.props(styles.title)}>
                {title}
              </span>
            ) : (
              title
            )}
            {updateStatus ??
              (updateTime && updatedAt && (
                <time
                  dateTime={new Date(updatedAt).toISOString()}
                  {...stylex.props(styles.updated)}
                >
                  {t('docs.library.updatedAt', { time: updateTime })}
                </time>
              ))}
          </div>
        </Flexbox>
      }
    />
  );
};

export const LibraryItemHeaderSkeleton = ({ right }: { right?: ReactNode }) => (
  <PageHeader
    right={right}
    left={
      <Flexbox aria-hidden horizontal align="center" gap={8}>
        <SkeletonBar height={16} width={16} />
        <div {...stylex.props(styles.details)}>
          <SkeletonBar height={12} width={112} />
          <SkeletonBar height={9} width={74} />
        </div>
      </Flexbox>
    }
  />
);
