'use client';

import { Flexbox } from '@lobehub/ui';
import type { MouseEvent, ReactNode } from 'react';
import { memo } from 'react';

import { getContainerTopInset } from '@/features/DesktopLayoutContainer/cssVariables';
import { User } from '@/features/HomeSidebar/Header/components/User';
import { useDensityTokens, useHeaderActionSize } from '@/styles/density';

import { BackButton } from './components/BackButton';
import { useCloseMobileNavDrawer } from './MobileDrawerContext';
import { ToggleLeftPanelButton } from './ToggleLeftPanelButton';

interface SideBarHeaderLayoutProps {
  backEscape?: boolean;
  /** A literal path that already carries its workspace scope. */
  backTo?: string;
  left?: ReactNode;
  /** Runs before the back navigation. Calling preventDefault cancels it. */
  onBack?: (event: MouseEvent) => void;
  paddingInline?: number | string;
  right?: ReactNode;
  showAccount?: boolean;
  showTogglePanelButton?: boolean;
}

const SideBarHeaderLayout = memo<SideBarHeaderLayoutProps>(
  ({
    left,
    right,
    backTo,
    backEscape,
    onBack,
    paddingInline = 6,
    showAccount = true,
    showTogglePanelButton = true,
  }) => {
    const { headerHeight } = useDensityTokens();
    const closeDrawer = useCloseMobileNavDrawer();
    const topInset = closeDrawer ? 0 : getContainerTopInset();
    const headerActionSize = useHeaderActionSize(true);

    return (
      <>
        <Flexbox
          horizontal
          align={'center'}
          flex={'none'}
          height={headerHeight + topInset}
          justify={'space-between'}
          paddingInline={paddingInline}
          style={{ overflow: 'hidden', paddingBlockStart: topInset }}
        >
          <Flexbox horizontal align={'center'} flex={1} style={{ minWidth: 0, overflow: 'hidden' }}>
            {showAccount ? <User /> : left}
          </Flexbox>
          <Flexbox horizontal align={'center'} flex={'none'} gap={2} justify={'flex-end'}>
            {showTogglePanelButton && <ToggleLeftPanelButton />}
            {(!showAccount || !left) && right}
          </Flexbox>
        </Flexbox>
        {showAccount && left && (
          <Flexbox
            horizontal
            align={'center'}
            flex={'none'}
            gap={2}
            paddingInline={6}
            style={{ minHeight: headerHeight, overflow: 'hidden' }}
          >
            {backTo && (
              <BackButton
                escape={backEscape}
                size={headerActionSize}
                to={backTo}
                onClick={onBack}
              />
            )}
            <Flexbox
              horizontal
              align={'center'}
              flex={1}
              style={{ minWidth: 0, overflow: 'hidden' }}
            >
              {left}
            </Flexbox>
            {right}
          </Flexbox>
        )}
      </>
    );
  },
);

export { SideBarHeaderLayout };
