import { Navigate, useLocation } from 'react-router';

import { PRIVATE_RESOURCE_PATH } from '@/features/ResourceHome/paths';

const LegacyPrivateManage = () => {
  const { hash, search } = useLocation();
  const params = new URLSearchParams(search);
  const file = params.get('file');
  if (file && !params.has('item')) params.set('item', file);
  params.delete('file');

  return (
    <Navigate replace to={{ hash, pathname: PRIVATE_RESOURCE_PATH, search: params.toString() }} />
  );
};

export default LegacyPrivateManage;
