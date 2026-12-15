'use client';

import { ActionIcon, Drawer, DrawerTitle, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { MenuIcon } from 'lucide-react';
import { memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { MOBILE_HEADER_ICON_SIZE } from '@/const/layoutTokens';
import { NavPanelDensityContext } from '@/features/NavPanel/density';
import { MobileNavDrawerContext } from '@/features/NavPanel/MobileDrawerContext';
import { NavPanelFooter } from '@/features/NavPanel/NavPanelFooter';
import { isMobileSurface } from '@/utils/mobileSurface';

import { useNavPanelDrawerContent } from './useNavPanelDrawerContent';

const styles = stylex.create({
  body: { flex: '1', minHeight: 0 },
  title: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});

/**
 * Desktop pages publish their sidebar (section nav, lists, pickers) through
 * `NavPanelPortal`, and only the desktop shell reads it. On mobile the same
 * registered content opens in a left drawer, so a page keeps its sub-navigation
 * without a mobile copy of every sidebar.
 */
const MobileNavPanelButton = memo(() => {
  const { t } = useTranslation('common');
  const { key } = useLocation();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === key;
  const close = useCallback(() => setOpenedAt(null), []);
  const includeHome = !isMobileSurface();

  const content = useNavPanelDrawerContent(includeHome);

  // Sidebar items navigate; picking one should reveal the page it opened.
  if (openedAt !== null && openedAt !== key) setOpenedAt(null);

  if (!content) return null;

  return (
    <>
      <ActionIcon
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t('navPanel.openMenu')}
        icon={MenuIcon}
        size={includeHome ? { blockSize: 44, size: 22 } : MOBILE_HEADER_ICON_SIZE}
        style={{ flexShrink: 0 }}
        title={t('navPanel.openMenu')}
        onClick={() => setOpenedAt(key)}
      />
      <Drawer
        noHeader
        closable={false}
        open={open}
        placement={'left'}
        styles={{ bodyContent: { padding: 0 } }}
        width={'100%'}
        style={{
          background: cssVar.colorBgContainer,
          padding:
            'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)',
        }}
        onClose={close}
      >
        <MobileNavDrawerContext value={close}>
          <NavPanelDensityContext value="loose">
            <DrawerTitle className={stylex.props(styles.title).className}>
              {t('navPanel.title')}
            </DrawerTitle>
            <Flexbox height={'100%'}>
              <div {...stylex.props(styles.body)}>{content}</div>
              {includeHome && <NavPanelFooter />}
            </Flexbox>
          </NavPanelDensityContext>
        </MobileNavDrawerContext>
      </Drawer>
    </>
  );
});

MobileNavPanelButton.displayName = 'MobileNavPanelButton';

export { MobileNavPanelButton };
