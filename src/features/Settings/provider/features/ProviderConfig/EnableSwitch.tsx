import { Skeleton, Tooltip } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { type FC } from 'react';

import { usePermission } from '@/hooks/usePermission';
import { aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';

import { EnableSwitch } from '../EnableSwitch';

const styles = stylex.create({
  switchLoading: {
    width: '44px !important',
    minWidth: '44px !important',
    height: '22px !important',
    borderRadius: '12px !important',
  },
});

interface SwitchProps {
  Component?: FC<{ id: string }>;
  id: string;
}

const Switch = ({ id, Component }: SwitchProps) => {
  const [enabled, isLoading] = useAiInfraStore((s) => [
    aiProviderSelectors.isProviderEnabled(id)(s),
    aiProviderSelectors.isAiProviderConfigLoading(id)(s),
  ]);
  const { allowed: canManageProvider, reason } = usePermission('manage_provider_key');

  if (isLoading)
    return <Skeleton className={stylex.props(styles.switchLoading).className} height={36} />;

  // slot for cloud
  if (Component) return <Component id={id} />;

  const switchNode = <EnableSwitch enabled={enabled} id={id} size={'default'} />;

  return canManageProvider ? switchNode : <Tooltip title={reason}>{switchNode}</Tooltip>;
};

export { Switch };
