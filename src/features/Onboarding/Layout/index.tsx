'use client';

import { CLASSIC_ONBOARDING_MAX_STEP } from '@lobechat/types';
import { cx, Divider, Flexbox, Text, useTheme } from '@lobehub/ui';
import { type FC, type PropsWithChildren, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { ProductLogo } from '@/components/Branding';
import { LangButton } from '@/features/User/UserPanel/LangButton';
import { ThemeButton } from '@/features/User/UserPanel/ThemeButton';
import { useIsDark } from '@/hooks/useIsDark';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { stashOnboardingCallbackUrl } from '@/utils/onboardingRedirect';

import { styles } from './style';

const OnBoardingContainer: FC<PropsWithChildren<{ step: number }>> = ({ children, step }) => {
  const { t } = useTranslation('onboarding');
  const scrollRef = useRef<HTMLDivElement>(null);
  const isDarkMode = useIsDark();
  const isMobile = useIsMobileWeb();
  const theme = useTheme();
  const { search } = useLocation();

  // Signup flows land here with a threaded `callbackUrl`; stash it so finish
  // points can restore the original target after onboarding completes.
  useEffect(() => {
    stashOnboardingCallbackUrl(search);
  }, [search]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [step]);

  return (
    <Flexbox
      className={styles.outerContainer}
      height={'100%'}
      width={'100%'}
      padding={
        isMobile
          ? 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
          : 8
      }
    >
      <Flexbox
        height={'100%'}
        ref={scrollRef}
        width={'100%'}
        className={cx(
          isMobile
            ? styles.innerContainerMobile
            : isDarkMode
              ? styles.innerContainerDark
              : styles.innerContainerLight,
        )}
      >
        <Flexbox
          horizontal
          align={'center'}
          gap={8}
          justify={'space-between'}
          padding={isMobile ? 12 : 16}
          width={'100%'}
        >
          <ProductLogo color={theme.colorText} size={28} type={'text'} />
          <Flexbox horizontal align={'center'} gap={16}>
            <Flexbox horizontal align={'center'}>
              <LangButton compact placement={'bottomRight'} />
              <Divider orientation={'vertical'} style={{ height: 24, marginInline: 8 }} />
              <ThemeButton placement={'bottomRight'} size={18} />
            </Flexbox>
          </Flexbox>
        </Flexbox>
        <Flexbox align="center" flex={1} paddingBlock={24} paddingInline={16}>
          <Flexbox gap={16} style={{ marginBlock: 'auto', maxWidth: 600 }} width="100%">
            <Text aria-live="polite" type="secondary">
              {t('stepProgress', { current: step, total: CLASSIC_ONBOARDING_MAX_STEP })}
            </Text>
            {children}
          </Flexbox>
        </Flexbox>
      </Flexbox>
    </Flexbox>
  );
};

export { OnBoardingContainer };
