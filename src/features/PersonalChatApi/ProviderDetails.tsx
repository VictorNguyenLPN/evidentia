import { Flexbox } from '@lobehub/ui';

import type { PersonalChatProvider } from '@/const/personalChatApi';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';

import { ProviderConnectionForm } from './ProviderConnectionForm';
import { ProviderModelList } from './ProviderModelList';
import { useProviderApiKey } from './useProviderApiKey';

interface ProviderDetailsProps {
  connection?: PersonalChatApiSettings['connections'][number];
  provider: PersonalChatProvider;
}

export const ProviderDetails = ({ connection, provider }: ProviderDetailsProps) => {
  const apiKey = useProviderApiKey(provider);
  return (
    <Flexbox gap={36}>
      <ProviderConnectionForm apiKey={apiKey} connection={connection} provider={provider} />
      <ProviderModelList apiKey={apiKey} connection={connection} provider={provider} />
    </Flexbox>
  );
};
