import { Navigate, useLocation } from 'react-router';

import { SHARED_LEGAL_PATH } from '@/features/ResourceHome/paths';

const LegacySharedLegal = () => {
  const { hash, pathname, search } = useLocation();
  const path = pathname.replace(/\/resource\/laws(?=\/|$)/, SHARED_LEGAL_PATH);
  return <Navigate replace to={{ hash, pathname: path, search }} />;
};

export default LegacySharedLegal;
