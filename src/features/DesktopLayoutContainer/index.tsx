import { Flexbox } from '@lobehub/ui';
import { type FC, type PropsWithChildren } from 'react';
import { useEffect, useMemo, useRef } from 'react';

import { useIsDark } from '@/hooks/useIsDark';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';

import { getInnerCssVariables, getOuterCssVariables } from './cssVariables';
import { LayoutContainerContext } from './LayoutContainerContext';
import { styles } from './style';

const DesktopLayoutContainer: FC<PropsWithChildren> = ({ children }) => {
  const innerContainerRef = useRef<HTMLDivElement>(null);
  const isDarkMode = useIsDark();
  const mobile = useIsMobileWeb();
  const [expand] = useGlobalStore((s) => [systemStatusSelectors.showLeftPanel(s)]);

  const outerCssVariables = useMemo(() => getOuterCssVariables({ expand }), [expand]);

  const innerCssVariables = useMemo(
    () => getInnerCssVariables({ isDark: isDarkMode }),
    [isDarkMode],
  );

  // Toast viewport is portaled to body, so it can't inherit the container-scoped vars
  useEffect(() => {
    const vars: Record<string, string> = {
      '--toast-border-radius': innerCssVariables['--container-border-radius'],
      '--toast-viewport-offset-x': '24px',
      '--toast-viewport-offset-y': '24px',
    };
    const root = document.documentElement;
    for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
    return () => {
      for (const key of Object.keys(vars)) root.style.removeProperty(key);
    };
  }, [innerCssVariables]);

  return (
    <Flexbox
      className={styles.outerContainer}
      height={'100%'}
      padding={mobile ? undefined : 8}
      width={'100%'}
      style={
        mobile
          ? {
              padding:
                'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)',
            }
          : outerCssVariables
      }
    >
      <Flexbox
        className={styles.innerContainer}
        height={'100%'}
        ref={innerContainerRef}
        width={'100%'}
        style={
          mobile ? { ...innerCssVariables, borderRadius: 0, borderWidth: 0 } : innerCssVariables
        }
      >
        <LayoutContainerContext value={innerContainerRef}>{children}</LayoutContainerContext>
      </Flexbox>
    </Flexbox>
  );
};
export { DesktopLayoutContainer };
