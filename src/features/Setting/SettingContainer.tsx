'use client';

import { type FlexboxProps } from '@lobehub/ui';
import { cssVar, Flexbox, useTheme } from '@lobehub/ui';
import { type PropsWithChildren, type ReactNode } from 'react';
import { memo } from 'react';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useInterfaceDensity } from '@/styles/density';

interface SettingContainerProps extends FlexboxProps {
  addonAfter?: ReactNode;
  addonBefore?: ReactNode;
  maxWidth?: number | string;
  variant?: 'default' | 'secondary';
}
const SettingContainer = memo<PropsWithChildren<SettingContainerProps>>(
  ({
    variant,
    maxWidth = 1024,
    children,
    addonAfter,
    addonBefore,
    style,
    paddingInline,
    ...rest
  }) => {
    const theme = useTheme(); // Keep for colorBgContainerSecondary (not in cssVar)
    const compact = useInterfaceDensity() === 'compact';
    const mobile = useIsMobileWeb();
    return (
      <Flexbox
        align={'center'}
        height={'100%'}
        width={'100%'}
        paddingInline={
          mobile && typeof paddingInline === 'number' ? Math.min(16, paddingInline) : paddingInline
        }
        style={{
          background:
            variant === 'secondary' ? theme.colorBgContainerSecondary : cssVar.colorBgContainer,
          overflowX: 'hidden',
          overflowY: 'auto',
          minHeight: 0,
          ...style,
        }}
        {...rest}
      >
        {addonBefore}
        <Flexbox
          flex={1}
          gap={compact || mobile ? 24 : 36}
          width={'100%'}
          style={{
            maxWidth,
          }}
        >
          {children}
        </Flexbox>
        {addonAfter}
      </Flexbox>
    );
  },
);

export { SettingContainer };
