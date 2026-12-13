'use client';

import { isDesktop } from '@lobechat/const';
import { Divider, Flexbox } from '@lobehub/ui';
import { Form } from '@lobehub/ui/form';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { SkeletonBar } from '@/components/Skeleton/Bar';
import { ProfileSkeleton } from '@/components/Skeleton/Settings/tabs/Profile';
import { SettingHeader } from '@/features/Settings/features/SettingHeader';
import { useServerConfigStore } from '@/store/serverConfig';
import { serverConfigSelectors } from '@/store/serverConfig/selectors';
import { useToolStore } from '@/store/tool';
import { ComposioServerStatus } from '@/store/tool/slices/composioStore';
import { useUserStore } from '@/store/user';
import { authSelectors, userProfileSelectors } from '@/store/user/selectors';

import { ComposioAuthorizationList } from './features/ComposioAuthorizationList';
import { openEditProfileModal } from './features/EditProfileModal';
import { EmailRow } from './features/EmailRow';
import { InterestsRow } from './features/InterestsRow';
import { PasswordRow } from './features/PasswordRow';
import { ProfileOverview } from './features/ProfileOverview';
import { ProfileRow } from './features/ProfileRow';
import { SignOutButton } from './features/SignOutButton';
import { SSOProvidersList } from './features/SSOProvidersList';

interface ProfileSettingProps {
  showSettingHeader?: boolean;
}

const ProfileSetting = ({ showSettingHeader = true }: ProfileSettingProps) => {
  const isLogin = useUserStore(authSelectors.isLogin);
  const [userProfile, isUserLoaded] = useUserStore((s) => [
    userProfileSelectors.userProfile(s),
    s.isLoaded,
  ]);
  const isLoadedAuthProviders = useUserStore(authSelectors.isLoadedAuthProviders);
  const fetchAuthProviders = useUserStore((s) => s.fetchAuthProviders);
  const enableComposio = useServerConfigStore(serverConfigSelectors.enableComposio);
  const disableEmailPassword = useServerConfigStore(serverConfigSelectors.disableEmailPassword);
  const [servers, isServersInit, useFetchUserComposioConnections] = useToolStore((s) => [
    s.composioServers,
    s.isComposioServersInit,
    s.useFetchUserComposioConnections,
  ]);
  const connectedServers = servers.filter((s) => s.status === ComposioServerStatus.ACTIVE);

  useFetchUserComposioConnections(enableComposio);

  useEffect(() => {
    if (isLogin) {
      fetchAuthProviders();
    }
  }, [isLogin, fetchAuthProviders]);

  const { t } = useTranslation('auth');

  if (!isUserLoaded)
    return (
      <>
        {showSettingHeader && <SettingHeader title={t('profile.title')} />}
        <ProfileSkeleton.Body />
      </>
    );

  const showEmail = Boolean(isLogin && userProfile?.email);
  const showPassword = isLogin && !isDesktop && !disableEmailPassword;
  const showSSO = isLogin && !isDesktop;
  const showIntegrations = enableComposio && isServersInit && connectedServers.length > 0;

  return (
    <>
      {showSettingHeader && <SettingHeader title={t('profile.title')} />}
      <Flexbox gap={28}>
        {isLogin && <ProfileOverview onEdit={openEditProfileModal} />}
        {isLogin && <InterestsRow />}
        {(showEmail || showPassword || showSSO) && (
          <Form.Group collapsible={false} title={t('profile.accountSecurity')} variant="filled">
            <Flexbox>
              {showEmail && <EmailRow />}
              {showEmail && (showPassword || showSSO) && <Divider style={{ margin: 0 }} />}
              {showPassword && <PasswordRow />}
              {showPassword && showSSO && <Divider style={{ margin: 0 }} />}
              {showSSO && (
                <ProfileRow anchor="profile-connected-accounts" label={t('profile.sso.providers')}>
                  {isLoadedAuthProviders ? (
                    <SSOProvidersList />
                  ) : (
                    <SkeletonBar height={22} width={120} />
                  )}
                </ProfileRow>
              )}
            </Flexbox>
          </Form.Group>
        )}
        {showIntegrations && (
          <Form.Group collapsible={false} title={t('profile.integrations')} variant="filled">
            <ProfileRow anchor="profile-authorizations" label={t('profile.authorizations.title')}>
              <ComposioAuthorizationList servers={connectedServers} />
            </ProfileRow>
          </Form.Group>
        )}
        {isLogin && (
          <Flexbox align="flex-end">
            <SignOutButton />
          </Flexbox>
        )}
      </Flexbox>
    </>
  );
};

export { ProfileSetting };
