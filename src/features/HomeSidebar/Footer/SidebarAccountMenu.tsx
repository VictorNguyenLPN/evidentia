'use client';

import { Button, DropdownMenu, type DropdownMenuProps, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';

import { UserAvatar } from '@/features/User/UserAvatar';

const styles = stylex.create({
  avatarRow: { alignItems: 'center', display: 'flex', flex: '1', gap: 8, minWidth: 0 },
  details: { display: 'flex', flex: '1', flexDirection: 'column', minWidth: 0, textAlign: 'start' },
  footer: {
    borderBlockStartColor: cssVar.colorBorderSecondary,
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: 1,
    flexShrink: 0,
    padding: 6,
  },
  name: {
    color: cssVar.colorText,
    fontSize: 13,
    fontWeight: 500,
    lineHeight: '18px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  popup: { width: 'min(288px, var(--anchor-width), var(--available-width))' },
  subtitle: { color: cssVar.colorTextSecondary, fontSize: 12, lineHeight: '16px' },
  trigger: {
    backgroundColor: { 'default': null, ':is([data-popup-open])': cssVar.colorFillTertiary },
    gap: 8,
    minHeight: 48,
    paddingInline: 8,
  },
});

export const SidebarAccountIdentity = ({
  displayName,
  subtitle,
}: {
  displayName: string;
  subtitle?: ReactNode;
}) => (
  <span {...stylex.props(styles.avatarRow)}>
    <UserAvatar aria-hidden shape="circle" size={30} title="" />
    <span {...stylex.props(styles.details)}>
      <span {...stylex.props(styles.name)}>{displayName}</span>
      {subtitle && <span {...stylex.props(styles.subtitle)}>{subtitle}</span>}
    </span>
  </span>
);

interface SidebarAccountMenuProps extends Omit<DropdownMenuProps, 'children'> {
  identity: ReactNode;
  menuKey?: string;
}

export const SidebarAccountMenu = ({
  identity,
  menuKey,
  ...menuProps
}: SidebarAccountMenuProps) => (
  <div {...stylex.props(styles.footer)}>
    <DropdownMenu
      iconSpaceMode="group"
      key={menuKey}
      placement="topLeft"
      popupProps={stylex.props(styles.popup)}
      // Keep the leading edge anchored even when it lands inside the collision padding.
      positionerProps={{ collisionAvoidance: { align: 'shift', fallbackAxisSide: 'none' } }}
      {...menuProps}
    >
      <Button block data-billboard-anchor="" variant="ghost" {...stylex.props(styles.trigger)}>
        {identity}
        <Icon aria-hidden color={cssVar.colorTextSecondary} icon={ChevronsUpDown} size={14} />
      </Button>
    </DropdownMenu>
  </div>
);
