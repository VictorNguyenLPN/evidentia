import { isDesktop } from '@lobechat/const';
import { type DropdownItem } from '@lobehub/ui';
import {
  ActionIcon,
  Button,
  confirmModal,
  DropdownMenu,
  Flexbox,
  Text,
  Tooltip,
} from '@lobehub/ui';
import { Plus, Unlink } from 'lucide-react';
import { type CSSProperties } from 'react';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { AuthIcons } from '@/components/AuthIcons';
import { normalizeProviderId } from '@/libs/better-auth/utils/client';
import { useServerConfigStore } from '@/store/serverConfig';
import { serverConfigSelectors } from '@/store/serverConfig/selectors';
import { useUserStore } from '@/store/user';
import { authSelectors } from '@/store/user/selectors';

const providerNameStyle: CSSProperties = {
  textTransform: 'capitalize',
};

export const SSOProvidersList = memo(() => {
  const isLogin = useUserStore(authSelectors.isLogin);
  const providers = useUserStore(authSelectors.authProviders);
  const hasPasswordAccount = useUserStore(authSelectors.hasPasswordAccount);
  const refreshAuthProviders = useUserStore((s) => s.refreshAuthProviders);
  const oAuthSSOProviders = useServerConfigStore(serverConfigSelectors.oAuthSSOProviders);
  const { t } = useTranslation('auth');

  // Allow unlink if user has multiple SSO providers OR has email/password login
  const allowUnlink = providers.length > 1 || hasPasswordAccount;
  const enableAuthActions = !isDesktop && isLogin;

  // Get linked provider IDs for filtering
  const linkedProviderIds = useMemo(() => {
    return new Set(providers.map((item) => item.provider));
  }, [providers]);

  // Get available providers for linking (filter out already linked)
  // Normalize provider IDs when comparing to handle aliases (e.g. microsoft-entra-id → microsoft)
  const availableProviders = useMemo(() => {
    return (oAuthSSOProviders || []).filter(
      (provider) => !linkedProviderIds.has(normalizeProviderId(provider)),
    );
  }, [oAuthSSOProviders, linkedProviderIds]);

  const handleUnlinkSSO = async (provider: string, accountId?: string) => {
    // Better-auth link/unlink operations are not available on desktop
    if (isDesktop) return;

    // The control is disabled when this is the only login method. Keep the
    // guard for callers outside the rendered list and for state races.
    if (!allowUnlink || !accountId) return;
    confirmModal({
      content: t('profile.sso.unlink.description', { provider }),
      okButtonProps: {
        danger: true,
      },
      onOk: async () => {
        const { unlinkAccount } = await import('@/libs/better-auth/authClient');
        await unlinkAccount({ accountId });
        refreshAuthProviders();
      },
      title: <span style={providerNameStyle}>{t('profile.sso.unlink.title', { provider })}</span>,
    });
  };

  const handleLinkSSO = async (provider: string) => {
    if (!enableAuthActions) return;

    const normalizedProvider = normalizeProviderId(provider);
    const { linkSocial } = await import('@/libs/better-auth/authClient');

    await linkSocial({
      callbackURL: '/settings/profile',
      provider: normalizedProvider,
    });
  };

  // Dropdown menu items for linking new providers
  const linkMenuItems: DropdownItem[] = availableProviders.map((provider) => ({
    icon: AuthIcons(provider, 16),
    key: provider,
    label: <span style={providerNameStyle}>{provider}</span>,
    onClick: () => handleLinkSSO(provider),
  }));

  return (
    <Flexbox align="flex-start" flex={1} gap={8} style={{ minWidth: 0 }}>
      {providers.length === 0 && <Text type="secondary">{t('profile.sso.empty')}</Text>}
      {providers.map((item) => (
        <Flexbox
          horizontal
          align={'center'}
          gap={8}
          justify={'space-between'}
          key={[item.provider, item.providerAccountId].join('-')}
          style={{ width: '100%' }}
        >
          <Flexbox horizontal align="center" gap={6} style={{ minWidth: 0 }} wrap="wrap">
            {AuthIcons(item.provider, 16)}
            <span style={providerNameStyle}>{item.provider}</span>
            {item.email && (
              <Text fontSize={12} style={{ overflowWrap: 'anywhere' }} type="secondary">
                · {item.email}
              </Text>
            )}
          </Flexbox>
          {!isDesktop && (
            <Tooltip title={!allowUnlink ? t('profile.sso.unlink.forbidden') : undefined}>
              <span>
                <ActionIcon
                  aria-label={t('profile.sso.unlink.action', { provider: item.provider })}
                  disabled={!allowUnlink || !item.accountId}
                  icon={Unlink}
                  size={'small'}
                  onClick={() => handleUnlinkSSO(item.provider, item.accountId)}
                />
              </span>
            </Tooltip>
          )}
        </Flexbox>
      ))}

      {enableAuthActions && availableProviders.length > 0 && (
        <DropdownMenu items={linkMenuItems} popupProps={{ style: { maxWidth: '200px' } }}>
          <Button icon={Plus} size="small">
            {t('profile.sso.link.button')}
          </Button>
        </DropdownMenu>
      )}
    </Flexbox>
  );
});
