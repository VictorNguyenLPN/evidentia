import { Flexbox, Select, Text } from '@lobehub/ui';
import { Form, useForm } from '@lobehub/ui/form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { ServiceModelFormSkeleton } from '@/components/Skeleton/Settings/tabs/ServiceModel';
import { FORM_STYLE } from '@/const/layoutTokens';
import { ModelLabel } from '@/features/ServiceModel/ServiceModelForm/ModelLabel';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useSaveState } from '@/hooks/useSaveState';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import type { AdminServiceModelSettings } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import { useAdminStore } from '@/store/admin/store';

import { AdminAccessError } from './AccessError';

const AUTOMATIC_MODEL_VALUE = 0;

export const ServiceModelManagement = () => {
  const { t } = useTranslation(['common', 'setting']);
  const viewerId = useOutletContext<string>();
  const mobile = useIsMobileWeb();
  const sync = adminActions.useFetchServiceModelRecommendations(viewerId);
  const settings = useAdminStore((state) => state.serviceModels[viewerId]);
  const form = useForm();
  const { status, lastSavedAt, save, retry } = useSaveState();
  const [activeRole, setActiveRole] =
    useState<AdminServiceModelSettings['roles'][number]['role']>();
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
          items={settings.roles.map(({ model, options, role }) => {
            const id = `admin-service-model-${role}`;
            const unavailable = model && !options.some((option) => option.id === model);
            return {
              children: (
                <Flexbox gap={8} paddingBlock={12}>
                  <Select
                    disabled={status === 'saving' || (!model && options.length === 0)}
                    id={id}
                    style={{ minHeight: mobile ? 48 : undefined }}
                    value={model ?? AUTOMATIC_MODEL_VALUE}
                    options={[
                      { label: t('admin.serviceModelAutomatic'), value: AUTOMATIC_MODEL_VALUE },
                      ...(unavailable
                        ? [
                            {
                              disabled: true,
                              label: t('admin.serviceModelUnavailable', { model }),
                              value: model,
                            },
                          ]
                        : []),
                      ...options.map(({ id, name }) => ({
                        label: <ModelLabel model={id} name={name} />,
                        title: name,
                        value: id,
                      })),
                    ]}
                    onChange={(next) => {
                      if (next !== AUTOMATIC_MODEL_VALUE && typeof next !== 'string') return;
                      setActiveRole(role);
                      void save(() =>
                        adminActions.setServiceModelRecommendation(
                          viewerId,
                          role,
                          next === AUTOMATIC_MODEL_VALUE ? null : next,
                        ),
                      );
                    }}
                  />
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
              title: <label htmlFor={id}>{t(`setting:serviceModel.role.${role}.title`)}</label>,
            };
          })}
          {...FORM_STYLE}
        />
      ) : sync.error ? null : (
        <ServiceModelFormSkeleton />
      )}
    </Flexbox>
  );
};
