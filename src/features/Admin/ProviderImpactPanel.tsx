import { Button, Flexbox, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useOutletContext } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { adminActions } from '@/store/admin/action';
import { adminProviderImpactResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';

export const ProviderImpactPanel = ({ model, provider }: { model?: string; provider: string }) => {
  const { t } = useTranslation(['common', 'setting']);
  const viewerId = useOutletContext<string>();
  const [open, setOpen] = useState(false);
  const params = { model, provider, viewerId };
  const sync = adminActions.useFetchProviderImpact(open && viewerId ? params : null);
  const impact = useAdminStore(
    (s) => s.providerImpactEntries[adminProviderImpactResource.key(params)],
  );
  return (
    <Flexbox align="start" gap={8} paddingBlock={8}>
      <Button aria-expanded={open} size="small" onClick={() => setOpen(!open)}>
        {t('admin.providerImpact')}
      </Button>
      {open && (
        <AsyncBoundary
          data={impact}
          error={sync.error}
          isLoading={!impact && !sync.error}
          onRetry={sync.revalidate}
        >
          {impact && (
            <Flexbox gap={4}>
              <Text type="secondary">
                {t(
                  impact.credentialsStored
                    ? 'admin.providerCredentialsConfigured'
                    : 'admin.providerCredentialsUnset',
                )}
              </Text>
              <Text>{t('admin.providerImpactCounts', impact)}</Text>
              {!!impact.roles.length && (
                <Link to="/service-model">
                  {t('admin.providerImpactRoles', {
                    roles: impact.roles
                      .map((role) => t(`setting:serviceModel.role.${role}.title`))
                      .join(', '),
                  })}
                </Link>
              )}
            </Flexbox>
          )}
        </AsyncBoundary>
      )}
    </Flexbox>
  );
};
