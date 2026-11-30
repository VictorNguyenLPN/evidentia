'use client';

import { BRANDING_NAME } from '@lobechat/business-const';
import { Center } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';

import Category from './features/Category';
import UserBanner from './features/UserBanner';

const MeHomePage = () => {
  return (
    <>
      <UserBanner />
      <Category />
      <Center padding={16} style={{ color: cssVar.colorTextDescription, fontSize: 12 }}>
        {BRANDING_NAME}
      </Center>
    </>
  );
};

export default MeHomePage;
