'use client';

import { Center, cssVar, Flexbox } from '@lobehub/ui';

import { getContainerTopInset } from '@/features/DesktopLayoutContainer/cssVariables';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { useDensityTokens, usePanelDensityTokens } from '@/styles/density';

import { SkeletonBar } from '../Bar';

export type SideBarHeaderVariant = 'account' | 'account-detail' | 'back';

export const SideBarHeaderSkeleton = ({
  variant = 'account',
}: {
  variant?: SideBarHeaderVariant;
}) => {
  const { headerHeight } = useDensityTokens();
  const { headerAvatarSize, iconSize, panelPaddingInline } = useNavItemMetrics();
  const topInset = getContainerTopInset();
  const backOnly = variant === 'back';

  return (
    <Flexbox aria-hidden flex={'none'}>
      <Flexbox
        horizontal
        align={'center'}
        gap={8}
        height={headerHeight + topInset}
        paddingInline={backOnly ? panelPaddingInline : 8}
        style={{ paddingBlockStart: topInset }}
      >
        <SkeletonBar
          height={backOnly ? iconSize : headerAvatarSize}
          width={backOnly ? iconSize : headerAvatarSize}
        />
        <SkeletonBar height={14} width={backOnly ? 72 : 96} />
      </Flexbox>
      {variant === 'account-detail' && (
        <Flexbox
          horizontal
          align={'center'}
          data-testid={'nav-sidebar-skeleton-detail'}
          gap={8}
          height={headerHeight}
          paddingInline={8}
        >
          <SkeletonBar height={iconSize} width={iconSize} />
          <SkeletonBar height={14} width={88} />
        </Flexbox>
      )}
    </Flexbox>
  );
};

const SkeletonNavItem = ({ hideIcon, width }: { hideIcon?: boolean; width: string }) => {
  const { fontSize, gap, iconBox, iconSize, paddingInline, rowHeight } = useNavItemMetrics();

  return (
    <Flexbox
      horizontal
      align={'center'}
      flex={'none'}
      gap={gap}
      height={rowHeight}
      paddingInline={paddingInline}
    >
      <Center flex={'none'} height={iconBox} width={iconBox}>
        {!hideIcon && (
          <SkeletonBar height={iconSize} radius={cssVar.borderRadiusSM} width={iconSize} />
        )}
      </Center>
      <Flexbox flex={1}>
        <SkeletonBar height={fontSize} width={width} />
      </Flexbox>
    </Flexbox>
  );
};

const TITLE_WIDTHS = [56, 72, 48, 64];
const ITEM_WIDTHS = ['62%', '44%', '70%', '52%', '66%', '48%', '58%', '74%'];

export const NavRowsSkeleton = ({
  count,
  seed = 0,
  gap = 1,
  hideIcon,
}: {
  count: number;
  gap?: number;
  seed?: number;
  hideIcon?: boolean;
}) => (
  <Flexbox gap={gap}>
    {Array.from({ length: count }).map((_, index) => (
      <SkeletonNavItem
        hideIcon={hideIcon}
        key={index}
        width={ITEM_WIDTHS[(seed * 3 + index) % ITEM_WIDTHS.length]}
      />
    ))}
  </Flexbox>
);

export const NavSectionSkeleton = ({
  rows,
  seed = 0,
  hideIcon,
  titleHeight,
}: {
  rows: number;
  seed?: number;
  hideIcon?: boolean;
  titleHeight?: number;
}) => {
  const { rowHeight, sectionTriggerPaddingInline } = useNavItemMetrics();

  return (
    <Flexbox gap={1}>
      <Flexbox
        flex={'none'}
        height={titleHeight ?? rowHeight}
        justify={'center'}
        paddingInline={sectionTriggerPaddingInline}
      >
        <SkeletonBar height={12} width={TITLE_WIDTHS[seed % TITLE_WIDTHS.length]} />
      </Flexbox>
      {rows > 0 && <NavRowsSkeleton count={rows} hideIcon={hideIcon} seed={seed} />}
    </Flexbox>
  );
};

export interface NavSkeletonShape {
  bodyGap?: number;
  bodyPaddingBlock?: number;
  groupGap?: number;
  groups?: (number | { textRows: number })[];
  groupTitleHeight?: number;
  headerVariant?: SideBarHeaderVariant;
  leadingRows?: number;
  navGap?: number;
  navRows?: number;
  search?: boolean;
}

export const NavSideBarSkeleton = ({
  bodyGap = 0,
  bodyPaddingBlock = 0,
  groups,
  groupTitleHeight,
  headerVariant,
  groupGap,
  leadingRows = 0,
  navGap = 1,
  navRows = 0,
  search = false,
}: NavSkeletonShape) => {
  const tokens = usePanelDensityTokens();
  const panelPaddingInline = tokens?.panelPaddingInline ?? 4;
  const hasBody = search || leadingRows > 0 || !!groups?.length;

  return (
    <Flexbox aria-busy data-testid={'nav-sidebar-skeleton'} gap={1} style={{ height: '100%' }}>
      <SideBarHeaderSkeleton variant={headerVariant} />
      {navRows > 0 && (
        <Flexbox
          data-testid={'nav-sidebar-skeleton-nav'}
          flex={'none'}
          paddingInline={panelPaddingInline}
        >
          <NavRowsSkeleton count={navRows} gap={navGap} />
        </Flexbox>
      )}
      {hasBody && (
        <Flexbox
          gap={bodyGap}
          paddingBlock={bodyPaddingBlock}
          paddingInline={panelPaddingInline}
          style={{ overflow: 'hidden' }}
        >
          {search && (
            <Flexbox data-testid={'nav-sidebar-skeleton-search'} paddingInline={4}>
              <SkeletonBar height={36} />
            </Flexbox>
          )}
          {leadingRows > 0 && <NavRowsSkeleton count={leadingRows} />}
          {!!groups?.length && (
            <Flexbox gap={groupGap ?? tokens?.sectionGap ?? 8}>
              {groups.map((rows, groupIndex) => (
                <NavSectionSkeleton
                  hideIcon={typeof rows !== 'number'}
                  key={groupIndex}
                  rows={typeof rows === 'number' ? rows : rows.textRows}
                  seed={groupIndex}
                  titleHeight={groupTitleHeight}
                />
              ))}
            </Flexbox>
          )}
        </Flexbox>
      )}
    </Flexbox>
  );
};

export const NAV_SKELETON_SHAPES: Record<string, NavSkeletonShape> = {
  'admin': { headerVariant: 'back', navRows: 3 },
  'agent': { groups: [0, 12], headerVariant: 'account-detail', navRows: 5 },
  'agent-docs': { groups: [6], headerVariant: 'account-detail' },
  'discover': { navRows: 6 },
  'eval': { bodyGap: 8, groups: [3, 3], groupTitleHeight: 27, leadingRows: 1 },
  'evalBench': { bodyGap: 8, groups: [3, 3], groupTitleHeight: 27, leadingRows: 1 },
  'group': { groups: [3, 8], headerVariant: 'account-detail' },
  'home': { groupGap: 1, groups: [2, { textRows: 4 }], navRows: 2 },
  'image': { bodyGap: 1, groups: [4], groupTitleHeight: 40, navGap: 0, navRows: 2 },
  'memory': { navRows: 7 },
  'music': { bodyGap: 1, groups: [4], groupTitleHeight: 40, navGap: 0, navRows: 2 },
  'page': { bodyGap: 1, groups: [12], navRows: 1 },
  'project': { bodyGap: 1, groups: [4], headerVariant: 'account-detail', leadingRows: 5 },
  'resource': { groupGap: 1, groups: [3, 3], headerVariant: 'back', navRows: 4 },
  'resourceLibrary': {
    bodyPaddingBlock: 8,
    groups: [6],
    headerVariant: 'account-detail',
    search: true,
  },
  'settings': {
    bodyGap: 4,
    groups: [5, 3, 3, 3, 0],
    groupTitleHeight: 27,
    headerVariant: 'back',
    search: true,
  },
  'video': { bodyGap: 1, groups: [4], groupTitleHeight: 40, navGap: 0, navRows: 2 },
  'workspace-settings': { groups: [5, 5, 6, 3], groupTitleHeight: 27, navRows: 1 },
};

export const DEFAULT_NAV_SKELETON_SHAPE: NavSkeletonShape = { groups: [6, 4] };
