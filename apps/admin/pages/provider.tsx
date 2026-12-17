import { useNavigate, useParams } from 'react-router';

import { ProviderRoutingToggle } from '@/features/Admin/ProviderRoutingToggle';
import { SettingsContextProvider } from '@/features/Settings/Layout/ContextProvider';
import { Layout } from '@/features/Settings/provider/_layout/Desktop';
import { ProviderDetailPage } from '@/features/Settings/provider/detail';

const AdminProvider = () => {
  const { providerId = 'all' } = useParams();
  const navigate = useNavigate();
  const select = (id: string) => navigate(id === 'all' ? '/provider' : `/provider/${id}`);

  return (
    <SettingsContextProvider
      value={{ showOpenAIApiKey: true, showOpenAIProxyUrl: true, systemAdmin: true }}
    >
      <Layout onProviderSelect={select}>
        {providerId === 'all' && <ProviderRoutingToggle />}
        <ProviderDetailPage showPriority id={providerId} onProviderSelect={select} />
      </Layout>
    </SettingsContextProvider>
  );
};

export default AdminProvider;
