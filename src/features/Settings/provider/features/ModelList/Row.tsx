import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { ModelIcon } from '@/components/LobeIcons';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useInterfaceDensity } from '@/styles/density';
import { densityVars } from '@/styles/densityVars';

const styles = stylex.create({
  desktop: {
    position: 'relative',
    borderRadius: `${cssVar.borderRadiusLG}px`,
    transition: 'all 200ms ease-in-out',
    backgroundColor: { 'default': null, ':hover': cssVar.colorFillTertiary },
  },
});

interface ProviderModelRowProps {
  action?: ReactNode;
  description?: ReactNode;
  desktopActions?: ReactNode;
  info?: ReactNode;
  inline?: ReactNode;
  mobileActions?: ReactNode;
  model: string;
  name: ReactNode;
  tags?: ReactNode;
}

export const ProviderModelRow = ({
  action,
  description,
  desktopActions,
  info,
  inline,
  mobileActions,
  model,
  name,
  tags,
}: ProviderModelRowProps) => {
  const compact = useInterfaceDensity() === 'compact';
  const mobile = useIsMobile();
  return (
    <Flexbox
      horizontal
      align="center"
      gap={mobile ? 12 : 24}
      justify="space-between"
      paddingBlock={mobile || !compact ? 12 : 4}
      width="100%"
      className={
        mobile ? undefined : stylex.props(styles.desktop, stylex.defaultMarker()).className
      }
      style={{
        minHeight: !mobile && compact ? 40 : undefined,
        paddingInline: densityVars.contentGap,
      }}
    >
      <Flexbox horizontal align="center" flex={1} gap={mobile ? 16 : 8} style={{ minWidth: 0 }}>
        <ModelIcon model={model} size={!mobile && compact ? 24 : 32} />
        <Flexbox flex={1} gap={mobile ? 4 : compact ? 0 : 2} style={{ minWidth: 0 }}>
          <Flexbox
            horizontal
            align="center"
            gap={8}
            style={!mobile && compact ? { fontSize: 13 } : undefined}
            wrap="wrap"
          >
            {name}
            {inline}
            {mobile ? (
              info
            ) : (
              <>
                {tags}
                {desktopActions}
              </>
            )}
          </Flexbox>
          {mobile ? <div>{tags}</div> : description}
        </Flexbox>
      </Flexbox>
      <Flexbox horizontal align="center" gap={mobile ? 4 : 8}>
        {mobile ? mobileActions : info}
        {action}
      </Flexbox>
    </Flexbox>
  );
};
