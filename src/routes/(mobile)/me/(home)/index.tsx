'use client';

import { BRANDING_DESCRIPTION, BRANDING_NAME } from '@lobechat/business-const';
import { Center } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';

import { Category } from '@/features/MobileMe/Home/Category';
import { UserBanner } from '@/features/MobileMe/Home/UserBanner';

const MeHomePage = () => {
  return (
    <>
      <UserBanner />
      <Category />
      <Center
        gap={6}
        padding={16}
        style={{
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          textAlign: 'center',
        }}
      >
        <span
          style={{
            color: cssVar.colorText,
            fontSize: 28,
            fontWeight: 900,
            letterSpacing: '0.2em',
            lineHeight: 1.2,
            userSelect: 'none',
          }}
        >
          {BRANDING_NAME}
        </span>
        <span
          style={{
            color: cssVar.colorTextSecondary,
            fontSize: 13,
            fontWeight: 500,
            letterSpacing: '0.02em',
            lineHeight: 1.4,
            userSelect: 'none',
          }}
        >
          {BRANDING_DESCRIPTION}
        </span>
      </Center>
    </>
  );
};

export default MeHomePage;
