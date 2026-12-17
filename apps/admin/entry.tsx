import '../../src/initialize';

import { ContextMenuHost, ModalHost, ToastHost, TooltipGroup } from '@lobehub/ui';
import { domMax, LazyMotion } from 'motion/react';
import { RouterProvider } from 'react-router/dom';

import { BootErrorBoundary, BootFailure } from '@/components/BootErrorBoundary';
import { AuthProvider } from '@/layout/AuthProvider';
import { AppTheme } from '@/layout/GlobalProvider/AppTheme';
import { NextThemeProvider } from '@/layout/GlobalProvider/NextThemeProvider';
import { QueryProvider } from '@/layout/GlobalProvider/Query';
import { Locale } from '@/layout/SPAGlobalProvider/Locale';
import { PrePaintSignal } from '@/libs/replica/PrePaintSignal';
import { createSPABrowserRouter, createSPARoot } from '@/spa/runtime';
import { ServerConfigStoreProvider } from '@/store/serverConfig/Provider';

import { adminRoutes } from './routes';

const router = createSPABrowserRouter(adminRoutes);

createSPARoot(document.getElementById('root')!).render(
  <BootErrorBoundary fallback={<BootFailure />}>
    <NextThemeProvider>
      <Locale defaultLang={navigator.language}>
        <AppTheme>
          <ServerConfigStoreProvider isMobile={window.matchMedia('(max-width: 767px)').matches}>
            <QueryProvider>
              <AuthProvider>
                <LazyMotion features={domMax}>
                  <TooltipGroup layoutAnimation={false}>
                    <PrePaintSignal>
                      <RouterProvider router={router} />
                    </PrePaintSignal>
                  </TooltipGroup>
                  <ModalHost />
                  <ToastHost />
                  <ContextMenuHost />
                </LazyMotion>
              </AuthProvider>
            </QueryProvider>
          </ServerConfigStoreProvider>
        </AppTheme>
      </Locale>
    </NextThemeProvider>
  </BootErrorBoundary>,
);
