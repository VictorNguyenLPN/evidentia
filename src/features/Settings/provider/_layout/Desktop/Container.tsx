'use client';

import { Flexbox } from '@lobehub/ui';
import { type PropsWithChildren, type ReactNode, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { NavHeader } from '@/features/NavHeader';
import { SettingContainer } from '@/features/Setting/SettingContainer';

const Container = ({
  children,
  headerActions,
}: PropsWithChildren<{ headerActions?: ReactNode }>) => {
  // This layout outlives a provider switch, so its scroll box keeps whatever
  // offset the previous provider was left at and the next one opens partway
  // down the page. Keyed on pathname rather than the route param: `:providerId`
  // is matched by the child route, so it is not visible from this layout.
  const { pathname } = useLocation();
  const scrollRef = useRef<HTMLElement>(null);

  // Before paint, so switching providers never flashes the old offset.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [pathname]);

  return (
    <Flexbox height={'100%'} style={{ minHeight: 0, minWidth: 0 }} width={'100%'}>
      <NavHeader right={headerActions} />
      <SettingContainer
        maxWidth={1024}
        paddingBlock={'24px 128px'}
        paddingInline={24}
        ref={scrollRef}
      >
        {children}
      </SettingContainer>
    </Flexbox>
  );
};
export { Container };
