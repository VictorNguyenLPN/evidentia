import { SERVICE_MODEL_ROLES } from '@lobechat/types';

import { serverConfigSelectors, useServerConfigStore } from '@/store/serverConfig';

import { SettingsSectionSkeleton } from '../Section';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

export const ImageSettingsSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsSectionSkeleton
      groups={[
        {
          control: { height: 32, width: 335 },
          labels: [text('settingImage.defaultCount.label', 96)],
          rows: 1,
          title: text('settingImage.defaultCount.title', 32, 18),
        },
      ]}
    />
  );
};

export const ServiceModelFormSkeleton = () => {
  const text = useSkeletonText('setting');
  const enableChannels = useServerConfigStore(serverConfigSelectors.enableChannels);
  const roles = SERVICE_MODEL_ROLES.filter((role) => role !== 'decision' || enableChannels);
  return (
    <SettingsSectionSkeleton
      groups={roles.map((role) => ({
        control: { height: 32, width: 260 },
        labels: [text('serviceModel.provider', 80), text('serviceModel.tierPicker', 80)],
        rows: 2,
        title: text(`serviceModel.role.${role}.title`, 110, 18),
      }))}
    />
  );
};

export const ServiceModelSkeleton: SettingsTabSkeleton = { Body: ServiceModelFormSkeleton };
