'use client';

import { Text } from '@lobehub/ui';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode } from 'react';

import { SETTINGS_ANCHOR_ROW_ATTR, SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { densityTokens } from '@/styles/density.stylex';

interface ProfileRowProps {
  action?: ReactNode;
  /** Settings-search anchor id; when set, the row becomes a scroll/highlight target */
  anchor?: string;
  children?: ReactNode;
  label: string;
}

const styles = stylex.create({
  action: {
    flexShrink: 0,
    marginInlineStart: 'auto',
  },
  body: {
    display: 'flex',
    flex: '1',
    gap: densityTokens['--lobe-density-content-gap'],
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    minWidth: '0',
  },
  label: { flexGrow: 0, flexShrink: 0, flexBasis: { default: '144px', [media.md]: 'auto' } },
  row: {
    display: 'flex',
    gap: { default: '16px', [media.md]: '6px' },
    alignItems: { default: 'center', [media.md]: 'stretch' },
    minHeight: '48px',
    paddingBlock: '12px',
    flexDirection: { default: null, [media.md]: 'column' },
  },
});

const ProfileRow = ({ anchor, label, children, action }: ProfileRowProps) => {
  const labelNode = <Text strong>{label}</Text>;

  return (
    <div
      {...stylex.props(styles.row)}
      {...(anchor ? { [SETTINGS_ANCHOR_ROW_ATTR]: '' } : undefined)}
    >
      <div {...stylex.props(styles.label)}>
        {anchor ? <SettingsSearchAnchor id={anchor}>{labelNode}</SettingsSearchAnchor> : labelNode}
      </div>
      <div {...stylex.props(styles.body)}>
        {children}
        {action && <div {...stylex.props(styles.action)}>{action}</div>}
      </div>
    </div>
  );
};

export { ProfileRow };
