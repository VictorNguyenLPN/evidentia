import { Button, confirmModal, Flexbox, Text, toast } from '@lobehub/ui';
import { Form, useForm } from '@lobehub/ui/form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useOutletContext } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { ServiceModelFormSkeleton } from '@/components/Skeleton/Settings/tabs/ServiceModel';
import { FORM_STYLE } from '@/const/layoutTokens';
import { ServiceModelPairPicker } from '@/features/ServiceModel/ServiceModelPairPicker';
import { useSaveState } from '@/hooks/useSaveState';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import type { AdminServiceModelSettings } from '@/services/admin';
import { aiProviderService } from '@/services/aiProvider';
import { adminActions } from '@/store/admin/action';
import { useAdminStore } from '@/store/admin/store';

import { AdminAccessError } from './AccessError';

export const ServiceModelManagement = () => {
  const { t } = useTranslation(['common', 'setting']);
  const viewerId = useOutletContext<string>();
  const sync = adminActions.useFetchServiceModelRecommendations(viewerId);
  const settings = useAdminStore((state) => state.serviceModels[viewerId]);
  const form = useForm();
  const { status, lastSavedAt, save, retry } = useSaveState();
  const [activeRole, setActiveRole] =
    useState<AdminServiceModelSettings['roles'][number]['role']>();
  const [checkingRole, setCheckingRole] = useState<typeof activeRole>();
  const { status: accessStatus } = normalizeAsyncError(sync.error);

  if (accessStatus === 401 || accessStatus === 403)
    return <AdminAccessError status={accessStatus} />;

  return (
    <Flexbox gap={16}>
      {!!sync.error && (
        <AsyncError error={sync.error} retrying={sync.isValidating} onRetry={sync.revalidate} />
      )}
      <Text type="secondary">{t('admin.serviceModelDescription')}</Text>
      {settings ? (
        <Form
          collapsible={false}
          form={form}
          itemsType="group"
          variant="filled"
          items={settings.roles.map(({ effective, options, role, selection }) => ({
            children: (
              <Flexbox gap={8} paddingBlock={12}>
                <ServiceModelPairPicker
                  disabled={status === 'saving' || (!selection && options.length === 0)}
                  options={options}
                  value={selection}
                  automatic={{
                    label: t('admin.serviceModelAutomatic'),
                    selection: effective ?? undefined,
                  }}
                  onChange={(next) => {
                    confirmModal({
                      content: t('admin.serviceModelApplySummary', {
                        role: t(`setting:serviceModel.role.${role}.title`),
                        selection: next
                          ? `${next.model} / ${next.provider}`
                          : t('admin.serviceModelAutomatic'),
                      }),
                      onOk: () => {
                        setActiveRole(role);
                        return save(() =>
                          adminActions.setServiceModelRecommendation(viewerId, role, next),
                        );
                      },
                      title: t('admin.serviceModelApplied'),
                    });
                  }}
                />
                {effective ? (
                  <Flexbox horizontal align="center" gap={8} wrap="wrap">
                    <Text type="secondary">
                      {t('admin.serviceModelEffective', {
                        selection: `${effective.model} / ${effective.provider}`,
                      })}
                    </Text>
                    <Link to={`/provider/${encodeURIComponent(effective.provider)}`}>
                      {t('setting:provider.title', { defaultValue: t('admin.providerSummary') })}
                    </Link>
                    <Button
                      disabled={!!checkingRole}
                      loading={checkingRole === role}
                      size="small"
                      onClick={async () => {
                        setCheckingRole(role);
                        try {
                          const result = await aiProviderService.checkProviderConnectivity(
                            effective.provider,
                            effective.model,
                            role === 'embedding' ? 'embedding' : undefined,
                          );
                          if (result.ok) toast.success(t('setting:llm.checker.pass'));
                          else toast.error(t('operationFailed'));
                        } catch {
                          toast.error(t('operationFailed'));
                        } finally {
                          setCheckingRole(undefined);
                        }
                      }}
                    >
                      {t('admin.serviceModelProbe')}
                    </Button>
                  </Flexbox>
                ) : (
                  selection && (
                    <Text type="warning">{t('admin.serviceModelChoiceUnavailable')}</Text>
                  )
                )}
                {options.length === 0 && (
                  <Text fontSize={13} type="secondary">
                    {t('admin.serviceModelNoOptions')}
                  </Text>
                )}
              </Flexbox>
            ),
            desc: t(`setting:serviceModel.role.${role}.desc`),
            extra: activeRole === role && (
              <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
            ),
            title: t(`setting:serviceModel.role.${role}.title`),
          }))}
          {...FORM_STYLE}
        />
      ) : sync.error ? null : (
        <ServiceModelFormSkeleton />
      )}
    </Flexbox>
  );
};
