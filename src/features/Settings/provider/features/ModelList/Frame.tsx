import { cssVar, Flexbox, Tabs } from '@lobehub/ui';
import type { ComponentProps, PropsWithChildren } from 'react';

import { useIsMobile } from '@/hooks/useIsMobile';
import { densityVars } from '@/styles/densityVars';

export const ProviderModelListFrame = ({ children }: PropsWithChildren) => {
  const mobile = useIsMobile();
  return (
    <Flexbox
      gap={16}
      paddingInline={mobile ? 12 : 0}
      style={{
        background: mobile ? cssVar.colorBgContainer : undefined,
        paddingBottom: 16,
        paddingTop: 8,
      }}
    >
      {children}
    </Flexbox>
  );
};

export const ProviderModelListToolbar = ({ children }: PropsWithChildren) => (
  <Flexbox
    gap={12}
    style={{
      background: cssVar.colorBgContainer,
      paddingBlock: densityVars.contentGap,
      position: 'sticky',
      top: 0,
      zIndex: 15,
    }}
  >
    {children}
  </Flexbox>
);

export const ProviderModelTabs = (
  props: Pick<ComponentProps<typeof Tabs>, 'activeKey' | 'items' | 'onChange'>,
) => (
  <Tabs
    {...props}
    size="small"
    style={{ marginBlockEnd: densityVars.contentGap, paddingInline: densityVars.contentGap }}
    variant="square"
  />
);
