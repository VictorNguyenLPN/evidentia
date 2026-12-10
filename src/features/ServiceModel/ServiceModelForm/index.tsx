'use client';

import { resolveServiceModel } from '@lobechat/const';
import { SERVICE_MODEL_ROLES, type ServiceModelSelection } from '@lobechat/types';
import { Flexbox } from '@lobehub/ui';
import { Form, useForm } from '@lobehub/ui/form';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { ServiceModelFormSkeleton } from '@/components/Skeleton/Settings/tabs/ServiceModel';
import { FORM_STYLE } from '@/const/layoutTokens';
import { SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { usePermission } from '@/hooks/usePermission';
import { useSaveState } from '@/hooks/useSaveState';
import { serverConfigSelectors, useServerConfigStore } from '@/store/serverConfig';
import { useUserStore } from '@/store/user';

import { RoleModelPicker } from '../RoleModelPicker';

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
  const form = useForm();
  const enableChannels = useServerConfigStore(serverConfigSelectors.enableChannels);
  const systemAgent = useUserStore((s) => s.settings.systemAgent);
  const defaultAgent = useUserStore((s) => s.settings.defaultAgent);
  const legacyEmbedding = useUserStore((s) => s.defaultSettings.systemAgent.fileEmbedding);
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
  const roles = SERVICE_MODEL_ROLES.filter((role) => role !== 'decision' || enableChannels);

  return (
    <Form
      collapsible={false}
      form={form}
      itemsType="group"
      variant="filled"
      items={roles.map((role) => ({
        children: (
          <Flexbox paddingBlock={12}>
            <RoleModelPicker
              disabled={!allowed || status === 'saving'}
              followsRecommendation={!settings.systemAgent?.roles?.[role]}
              role={role}
              value={resolveServiceModel(role, settings, legacyEmbedding)}
              onChange={(choice) => {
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
        ...(role === 'orchestrator' && {
          extra:
            status === 'idle' ? (
              reason
            ) : (
              <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
            ),
        }),
      }))}
      {...FORM_STYLE}
    />
  );
};

export { ServiceModelForm };
