'use client';

import { Flexbox } from '@lobehub/ui';

import {
  featureFlagsSelectors,
  serverConfigSelectors,
  useServerConfigStore,
} from '@/store/serverConfig';

import { SettingsSectionSkeleton, type SettingsSectionSkeletonGroup } from '../Section';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

/**
 * The storage tab: data transfer, settings maintenance, the
 * analytics group when docs are hidden, and on Cloud the account-deletion group
 * 16px below. Group titles and row labels are static copy.
 */
const Body = () => {
  const text = useSkeletonText('setting');
  const enableBusinessFeatures = useServerConfigStore(serverConfigSelectors.enableBusinessFeatures);
  const { hideDocs } = useServerConfigStore(featureFlagsSelectors);

  const transfer: SettingsSectionSkeletonGroup = {
    control: { height: 32, width: 88 },
    labels: [
      text('storage.actions.import.title', 64),
      ...(enableBusinessFeatures ? [text('storage.actions.export.title', 64)] : []),
    ],
    rows: enableBusinessFeatures ? 2 : 1,
    title: text('storage.transfer.title', 80, 18),
  };
  const maintenance: SettingsSectionSkeletonGroup = {
    control: { height: 32, width: 88 },
    labels: [text('danger.reset.title', 96)],
    rows: 1,
    title: text('storage.maintenance.title', 112, 18),
    withDesc: [true],
  };
  const analytics: SettingsSectionSkeletonGroup = {
    control: { height: 22, width: 44 },
    labels: [text('analytics.telemetry.title', 96)],
    rows: 1,
    title: text('analytics.title', 64, 18),
  };

  return (
    <Flexbox aria-busy gap={16}>
      <SettingsSectionSkeleton
        gap={16}
        groups={[...(hideDocs ? [analytics] : []), transfer, maintenance]}
      />
      {enableBusinessFeatures && <AccountDeletionSkeleton />}
    </Flexbox>
  );
};

/** Cloud's account-deletion group: one labelled row with a description and a danger button. */
export const AccountDeletionSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsSectionSkeleton
      groups={[
        {
          control: { height: 32, width: 112 },
          labels: [text('accountDeletion.title', 64)],
          rows: 1,
          title: text('accountDeletion.sectionTitle', 64, 18),
        },
      ]}
    />
  );
};

const StorageSkeleton: SettingsTabSkeleton = { Body };

export { StorageSkeleton };
