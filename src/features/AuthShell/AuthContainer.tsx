'use client';

import { BRANDING_NAME } from '@lobechat/business-const';
import { Center, cx, Divider, Flexbox } from '@lobehub/ui';
import { type FC, type PropsWithChildren, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { ProductLogo } from '@/components/Branding';
import { useIsDark } from '@/hooks/useIsDark';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { AuthFooterLinks } from './AuthFooterLinks';
import { AuthLangButton } from './AuthLangButton';
import { AuthThemeButton } from './AuthThemeButton';
import { isEmbeddedAuth } from './embedded';
import { styles } from './style';

const authTitles = [
  { key: 'betterAuth.resetPassword.title', path: '/reset-password' },
  { key: 'betterAuth.signin.emailStep.title', path: '/signin' },
  { key: 'betterAuth.signup.title', path: '/signup' },
] as const;

const AuthContainer: FC<PropsWithChildren> = ({ children }) => {
  const { t } = useTranslation('auth');
  const { pathname } = useLocation();
  const routeTitle = authTitles.find(({ path }) => path === pathname.replace(/\/$/, ''));
  const title = routeTitle ? t(routeTitle.key) : BRANDING_NAME;
  const isDarkMode = useIsDark();
  const mobile = useIsMobileWeb();

  useEffect(() => {
    document.title = title;
  }, [title]);

  // Inside Lobot's sign-in window the page is the whole window: no card frame, and none of
  // the website chrome (logo, language/theme switches, footer links). Terms and privacy stay
  // reachable through the agreement checkbox.
  if (isEmbeddedAuth())
    return (
      <Flexbox className={styles.embeddedContainer} height={'100%'} padding={24} width={'100%'}>
        {/* Auto margins center short pages and let tall ones scroll from the top. */}
        <Flexbox align={'center'} style={{ marginBlock: 'auto' }} width={'100%'}>
          {children}
        </Flexbox>
      </Flexbox>
    );

  return (
    <Flexbox
      className={styles.outerContainer}
      height={'100%'}
      width={'100%'}
      padding={
        mobile
          ? 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
          : 8
      }
    >
      <Flexbox
        className={cx(isDarkMode ? styles.innerContainerDark : styles.innerContainerLight)}
        height={'100%'}
        style={mobile ? { borderRadius: 0, borderWidth: 0, overflowY: 'auto' } : undefined}
        width={'100%'}
      >
        <Flexbox horizontal align={'center'} flex={'none'} padding={16} width={'100%'}>
          <a aria-label={BRANDING_NAME} href={'/'} style={{ display: 'inline-flex' }}>
            <ProductLogo size={40} />
          </a>
        </Flexbox>
        <Center
          flex={mobile ? '1 0 auto' : undefined}
          height={mobile ? undefined : '100%'}
          padding={16}
          width={'100%'}
        >
          {children}
        </Center>
        <Flexbox
          horizontal
          align={'center'}
          flex={'none'}
          gap={mobile ? 8 : undefined}
          justify={'space-between'}
          padding={16}
          width={'100%'}
          wrap={mobile ? 'wrap' : undefined}
        >
          <Flexbox horizontal align={'center'}>
            <AuthLangButton />
            <Divider orientation={'vertical'} style={{ height: 24, marginInline: 8 }} />
            <AuthThemeButton size={18} />
          </Flexbox>
          <AuthFooterLinks />
        </Flexbox>
      </Flexbox>
    </Flexbox>
  );
};

export { AuthContainer };
