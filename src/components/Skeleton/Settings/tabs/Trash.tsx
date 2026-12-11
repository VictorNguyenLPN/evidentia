'use client';

import { TRASH_RETENTION_DAYS } from '@lobechat/const';
import { Flexbox, Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

import { LiteTable, type LiteTableColumn } from '@/components/LiteTable';
import {
  TRASH_LIST_BREAKPOINT,
  trashListLayout,
  trashNameHeaderStyle,
} from '@/features/Settings/trash/features/trashListLayout';

import { SkeletonBar } from '../../Bar';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

/** A header-only column: the skeleton rows never call `render`. */
const headColumn = (column: Partial<LiteTableColumn<never>> & { key: string }) =>
  ({ render: () => null, title: '', ...column }) as LiteTableColumn<never>;

/**
 * The retention note above the bin: type filter and "Empty" button over the
 * fixed-layout table, whose column heads are static copy. `LiteTable` draws the
 * same skeleton rows `TrashList` shows while its first page loads.
 */
const Body = () => {
  const { t, ready } = useTranslation('setting');
  const text = useSkeletonText('setting');

  const columns = [
    headColumn({
      headerStyle: trashNameHeaderStyle,
      key: 'name',
      listSlot: 'title',
      title: text('trash.columns.name', 32, 14),
      width: 'clamp(320px, 36cqw, 420px)',
    }),
    headColumn({ key: 'type', title: text('trash.columns.type', 32, 14) }),
    headColumn({ key: 'deletedAt', title: text('trash.columns.deletedAt', 56, 14) }),
    headColumn({ key: 'expiresAt', title: text('trash.columns.expiresIn', 56, 14) }),
    headColumn({
      key: 'actions',
      listSlot: 'actions',
      title: text('trash.columns.actions', 48, 14),
      width: 200,
    }),
  ];

  return (
    <Flexbox aria-busy gap={12}>
      <Text type={'secondary'}>
        {ready ? (
          t('trash.desc', { days: TRASH_RETENTION_DAYS })
        ) : (
          <SkeletonBar height={14} width={320} />
        )}
      </Text>
      <div {...stylex.props(trashListLayout.container)}>
        <div {...stylex.props(trashListLayout.toolbar)}>
          <Flexbox horizontal gap={8}>
            <SkeletonBar height={32} radius={8} width={56} />
            <SkeletonBar height={32} radius={8} width={88} />
          </Flexbox>
          <SkeletonBar height={32} radius={8} width={112} />
        </div>
        <LiteTable
          loading
          columns={columns}
          listBreakpoint={TRASH_LIST_BREAKPOINT}
          rowKey={() => ''}
          tableLayout={'fixed'}
        />
      </div>
    </Flexbox>
  );
};

const TrashSkeleton: SettingsTabSkeleton = { Body };

export { TrashSkeleton };
