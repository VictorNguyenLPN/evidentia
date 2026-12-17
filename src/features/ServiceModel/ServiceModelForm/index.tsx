'use client';

import {
  getServiceModelRecommendation,
  getServiceModelSelection,
  resolveServiceModel,
} from '@lobechat/const';
import {
  EVIDENTIA_SERVICE_MODEL_ROLES,
  type ServiceModelRole,
  type ServiceModelSelection,
} from '@lobechat/types';
import { Flexbox } from '@lobehub/ui';
import { Form, useForm } from '@lobehub/ui/form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { ServiceModelFormSkeleton } from '@/components/Skeleton/Settings/tabs/ServiceModel';
import { FORM_STYLE } from '@/const/layoutTokens';
import { SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { usePermission } from '@/hooks/usePermission';
import { useSaveState } from '@/hooks/useSaveState';
import { useUserStore } from '@/store/user';

import { RoleModelPicker } from '../RoleModelPicker';
import { isSameModel } from '../serviceModelState';

const ServiceModelForm = ({ scope = 'personal' }: { scope?: 'personal' | 'workspace' }) =>
  scope === 'workspace' ? <WorkspaceServiceModels /> : <ServiceModels />;

const WorkspaceServiceModels = () => {
  const useFetchPreferences = useUserStore((s) => s.useFetchWorkspaceUserPreference);
  const { data, error, mutate } = useFetchPreferences();
  if (!data) {
    return error ? <AsyncError error={error} onRetry={mutate} /> : <ServiceModelFormSkeleton />;
  }
  return <ServiceModels workspaceRoles={data.serviceModelRoles ?? {}} />;
};

const ServiceModels = ({ workspaceRoles }: { workspaceRoles?: ServiceModelSelection }) => {
  const { t } = useTranslation('setting');
  const { allowed, reason } = usePermission('manage_settings');
  const { status, lastSavedAt, save, retry } = useSaveState();
  const [saveRole, setSaveRole] = useState<ServiceModelRole>();
  const form = useForm();
  const systemAgent = useUserStore((s) => s.settings.systemAgent);
  const defaultAgent = useUserStore((s) => s.settings.defaultAgent);
  const legacyEmbedding = useUserStore((s) => s.defaultSettings.systemAgent.fileEmbedding);
  const recommendations = useUserStore((s) => s.userState?.serviceModelRecommendations);
  const ready = useUserStore((s) => s.isUserStateInit);
  const error = useUserStore((s) => s.isUserStateInitError);
  const refresh = useUserStore((s) => s.refreshUserState);
  const write = useUserStore((s) => s.updateServiceModelRoles);

  if (!ready) {
    return error ? <AsyncError error={error} onRetry={refresh} /> : <ServiceModelFormSkeleton />;
  }

  const settings = workspaceRoles
    ? { systemAgent: { roles: workspaceRoles } }
    : { defaultAgent, systemAgent };

  return (
    <Form
      collapsible={false}
      form={form}
      itemsType="group"
      variant="filled"
      items={EVIDENTIA_SERVICE_MODEL_ROLES.map((role) => {
        const recommendation = getServiceModelRecommendation(role, recommendations);
        const value = resolveServiceModel(
          role,
          settings,
          recommendations?.embedding ? undefined : legacyEmbedding,
          recommendation,
        );
        return {
          children: (
            <Flexbox paddingBlock={12}>
              <RoleModelPicker
                disabled={!allowed || status === 'saving'}
                recommendation={recommendation}
                role={role}
                value={value}
                followsRecommendation={
                  !getServiceModelSelection(role, settings) && isSameModel(value, recommendation)
                }
                onChange={(choice) => {
                  setSaveRole(role);
                  void save(() =>
                    write({ [role]: choice }, workspaceRoles ? 'workspace' : 'personal'),
                  );
                }}
              />
            </Flexbox>
          ),
          desc: t(`serviceModel.role.${role}.desc`),
          title: (
            <SettingsSearchAnchor id={`service-model-${role}`}>
              {t(`serviceModel.role.${role}.title`)}
            </SettingsSearchAnchor>
          ),
          extra:
            role === saveRole ? (
              <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
            ) : role === 'llm' ? (
              reason
            ) : undefined,
        };
      })}
      {...FORM_STYLE}
    />
  );
};

export { ServiceModelForm };
