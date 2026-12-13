import { Button, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { PencilIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { HeatmapStats } from '@/features/Settings/stats/features/visualization/HeatmapStats';
import { SETTINGS_ANCHOR_ROW_ATTR, SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { UserAvatar } from '@/features/User/UserAvatar';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { ProfileActivityHeatmap } from './ProfileActivityHeatmap';

const styles = stylex.create({
  activityHeading: { color: cssVar.colorText, fontSize: 14, fontWeight: 600, margin: 0 },
  handle: { color: cssVar.colorTextSecondary, fontSize: 14, overflowWrap: 'anywhere' },
  edit: { gridColumn: { 'default': 'auto', '@media (max-width: 540px)': '2' } },
  identity: {
    alignItems: 'center',
    display: 'grid',
    columnGap: 14,
    gridTemplateColumns: {
      'default': 'auto minmax(0, 1fr) auto',
      '@media (max-width: 540px)': 'auto minmax(0, 1fr)',
    },
    rowGap: 6,
  },
  name: {
    color: cssVar.colorText,
    fontSize: 24,
    fontWeight: 600,
    lineHeight: 1.25,
    margin: 0,
    overflowWrap: 'anywhere',
  },
  overview: { display: 'flex', flexDirection: 'column', gap: 20 },
});

export const ProfileOverview = ({ onEdit }: { onEdit: () => void }) => {
  const { t } = useTranslation('auth');
  const nameId = useId();
  const workspaceId = useActiveWorkspaceId();
  const name = useUserStore(userProfileSelectors.displayUserName);
  const username = useUserStore(userProfileSelectors.username);

  return (
    <section aria-labelledby={nameId} {...stylex.props(styles.overview)}>
      <div {...stylex.props(styles.identity)} {...{ [SETTINGS_ANCHOR_ROW_ATTR]: '' }}>
        <UserAvatar aria-hidden shape="circle" size={56} />
        <Flexbox gap={2}>
          <h2 id={nameId} {...stylex.props(styles.name)}>
            {name || t('profile.title')}
          </h2>
          {username && username !== name && (
            <span {...stylex.props(styles.handle)}>@{username}</span>
          )}
        </Flexbox>
        <div {...stylex.props(styles.edit)}>
          <SettingsSearchAnchor id="profile-avatar">
            <SettingsSearchAnchor id="profile-full-name">
              <SettingsSearchAnchor id="profile-username">
                <Button icon={PencilIcon} size="small" onClick={onEdit}>
                  {t('profile.editProfile')}
                </Button>
              </SettingsSearchAnchor>
            </SettingsSearchAnchor>
          </SettingsSearchAnchor>
        </div>
      </div>
      {!workspaceId && (
        <Flexbox gap={12}>
          <h3 {...stylex.props(styles.activityHeading)}>{t('stats.lastYearActivity')}</h3>
          <HeatmapStats includeTotal />
          <ProfileActivityHeatmap />
        </Flexbox>
      )}
    </section>
  );
};
