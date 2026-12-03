import { Outlet } from 'react-router';

import { MobileContentLayout } from '@/components/server/MobileNavLayout';
import { Header } from '@/features/MobileMe/Profile/Header';

const Layout = () => {
  return (
    <MobileContentLayout header={<Header />}>
      <Outlet />
    </MobileContentLayout>
  );
};

export default Layout;
