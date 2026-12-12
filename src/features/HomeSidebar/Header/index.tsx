'use client';

import { BRANDING_NAME } from '@lobechat/business-const';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import { useNavItemMetrics } from '@/features/NavPanel/density';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';

import { Nav } from './components/Nav';

const HEADER_PADDING_INLINE = 6;

const styles = stylex.create({
  brand: (paddingInlineStart: number) => ({
    borderRadius: cssVar.borderRadiusSM,
    color: cssVar.colorText,
    display: 'inline-flex',
    fontSize: 18,
    fontWeight: 600,
    lineHeight: '24px',
    letterSpacing: '2px',
    outlineOffset: -2,
    paddingBlock: 2,
    paddingInlineEnd: 2,
    paddingInlineStart,
    textDecoration: 'none',
  }),
});

const Header = () => {
  const { iconBox, iconSize, paddingInline, panelPaddingInline } = useNavItemMetrics();
  const iconInset = panelPaddingInline + paddingInline + (iconBox - iconSize) / 2;

  return (
    <>
      <SideBarHeaderLayout
        paddingInline={HEADER_PADDING_INLINE}
        showAccount={false}
        left={
          <WorkspaceLink
            escape
            to="/"
            {...stylex.props(styles.brand(iconInset - HEADER_PADDING_INLINE))}
          >
            {BRANDING_NAME}
          </WorkspaceLink>
        }
      />
      <Nav />
    </>
  );
};

export { Header };
