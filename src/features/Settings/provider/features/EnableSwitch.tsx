import { Switch, type SwitchProps, toast } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';

interface EnableSwitchProps {
  enabled: boolean;
  id: string;
  name?: string;
  size?: SwitchProps['size'];
}

export const ProviderToggle = ({
  provider,
  size = 'small',
  ...props
}: Pick<SwitchProps, 'disabled' | 'loading' | 'onChange' | 'size' | 'value'> & {
  provider: string;
}) => {
  const { t } = useTranslation('modelProvider');
  return <Switch {...props} aria-label={t('menu.enableProvider', { provider })} size={size} />;
};

export const EnableSwitch = ({ id, enabled, name, size }: EnableSwitchProps) => {
  const { t } = useTranslation('modelProvider');
  const { allowed: canManageProvider } = usePermission('manage_provider_key');
  const toggleProviderEnabled = useAiInfraStore((s) => s.toggleProviderEnabled);
  const loading = useAiInfraStore(aiProviderSelectors.isProviderLoading(id));

  return (
    <ProviderToggle
      disabled={!canManageProvider}
      loading={loading}
      provider={name || id}
      size={size}
      value={enabled}
      onChange={async (checked) => {
        if (!canManageProvider || loading) return;
        try {
          await toggleProviderEnabled(id, checked);
        } catch {
          toast.error(t('menu.toggleFailed'));
        }
      }}
    />
  );
};
