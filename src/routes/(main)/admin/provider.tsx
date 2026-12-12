import { useNavigate, useParams } from 'react-router';

import { Layout } from '@/features/Settings/provider/_layout/Desktop';
import { ProviderDetailPage } from '@/features/Settings/provider/detail';

const AdminProvider = () => {
  const { providerId = 'all' } = useParams();
  const navigate = useNavigate();
  const select = (id: string) =>
    navigate(id === 'all' ? '/admin/provider' : `/admin/provider/${id}`);

  return (
    <Layout mobileList={providerId === 'all'} onProviderSelect={select}>
      <ProviderDetailPage id={providerId} onProviderSelect={select} />
    </Layout>
  );
};

export default AdminProvider;
