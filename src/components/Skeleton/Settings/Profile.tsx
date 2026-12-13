'use client';

import { isDesktop } from '@lobechat/const';
import { Divider, Flexbox } from '@lobehub/ui';
import { Form } from '@lobehub/ui/form';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { serverConfigSelectors, useServerConfigStore } from '@/store/serverConfig';
import { useUserStore } from '@/store/user';
import { authSelectors, userProfileSelectors } from '@/store/user/selectors';

import { SkeletonBar } from '../Bar';
import { useSkeletonText } from './useSkeletonText';

const SettingsProfileSkeleton = () => {
  const isLogin = useUserStore(authSelectors.isLogin);
  const isLoaded = useUserStore(authSelectors.isLoaded);
  const email = useUserStore(userProfileSelectors.email);
  const workspaceId = useActiveWorkspaceId();
  const disableEmailPassword = useServerConfigStore(serverConfigSelectors.disableEmailPassword);
  const text = useSkeletonText('auth');
  const showPassword = !isDesktop && !disableEmailPassword;
  const labels = [
    ...(!isLoaded || email ? ['profile.email'] : []),
    ...(showPassword ? ['profile.password'] : []),
    ...(!isDesktop ? ['profile.sso.providers'] : []),
  ];

  if (isLoaded && !isLogin) return null;

  return (
    <Flexbox aria-busy data-testid="settings-profile-skeleton" gap={28}>
      <Flexbox gap={20}>
        <Flexbox horizontal align="center" gap={14}>
          <SkeletonBar height={56} radius="50%" width={56} />
          <Flexbox flex={1} gap={6}>
            <SkeletonBar height={24} width="min(100%, 180px)" />
            <SkeletonBar height={14} width="min(100%, 100px)" />
          </Flexbox>
          <SkeletonBar height={28} width={90} />
        </Flexbox>
        {!workspaceId && (
          <Flexbox gap={8}>
            {text('stats.lastYearActivity', 104, 20)}
            <SkeletonBar height={72} />
            <SkeletonBar height={118} />
          </Flexbox>
        )}
      </Flexbox>
      <Flexbox gap={8}>
        <Flexbox horizontal align="center" justify="space-between">
          {text('profile.interests', 72, 20)}
          <SkeletonBar height={28} width={96} />
        </Flexbox>
        <SkeletonBar height={22} width={140} />
      </Flexbox>
      {labels.length > 0 && (
        <Form.Group
          collapsible={false}
          title={text('profile.accountSecurity', 128, 18)}
          variant="filled"
        >
          <Flexbox>
            {labels.map((label, index) => (
              <Flexbox key={label}>
                {index > 0 && <Divider style={{ margin: 0 }} />}
                <Flexbox
                  horizontal
                  align="center"
                  gap={8}
                  justify="space-between"
                  style={{ minHeight: 52 }}
                >
                  {text(label, 96, 22)}
                  <SkeletonBar height={24} width={88} />
                </Flexbox>
              </Flexbox>
            ))}
          </Flexbox>
        </Form.Group>
      )}
    </Flexbox>
  );
};

export { SettingsProfileSkeleton };
