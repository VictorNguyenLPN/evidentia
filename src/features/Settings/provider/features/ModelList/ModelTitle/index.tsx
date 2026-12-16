import {
  ActionIcon,
  Button,
  confirmModal,
  DropdownMenu,
  Flexbox,
  Skeleton,
  Text,
  toast,
  Tooltip,
} from '@lobehub/ui';
import { CircleX, EllipsisVertical, LucideRefreshCcwDot, PlusIcon } from 'lucide-react';
import { memo, use, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsAdminProviderSettings } from '@/features/Settings/Layout/ContextProvider';
import { useIsMobile } from '@/hooks/useIsMobile';
import { usePermission } from '@/hooks/usePermission';
import { useAiInfraStore } from '@/store/aiInfra';
import { aiModelSelectors } from '@/store/aiInfra/selectors';
import { useDensityTokens } from '@/styles/density';

import { createCreateNewModelModal } from '../CreateNewModelModal';
import { ProviderModelListToolbar } from '../Frame';
import { ProviderSettingsContext } from '../ProviderSettingsContext';
import { Search } from './Search';

interface ModelFetcherProps {
  provider: string;
  showAddNewModel?: boolean;
  showModelFetcher?: boolean;
}

const ModelTitle = memo<ModelFetcherProps>(
  ({ provider, showAddNewModel = true, showModelFetcher = true }) => {
    const { t } = useTranslation(['modelProvider', 'common']);
    const systemAdmin = useIsAdminProviderSettings();

    const { allowed: canManageProvider, reason } = usePermission('manage_provider_key');
    const [
      searchKeyword,
      isEmpty,
      hasRemoteModels,
      fetchRemoteModelList,
      clearObtainedModels,
      clearModelsByProvider,
      useFetchAiProviderModels,
    ] = useAiInfraStore((s) => [
      s.modelSearchKeyword,
      aiModelSelectors.isEmptyAiProviderModelList(s),
      aiModelSelectors.hasRemoteModels(s),
      s.fetchRemoteModelList,
      s.clearRemoteModels,
      s.clearModelsByProvider,
      s.useFetchAiProviderModels,
    ]);

    const { isLoading } = useFetchAiProviderModels(provider);

    const [fetchRemoteModelsLoading, setFetchRemoteModelsLoading] = useState(false);
    const [clearRemoteModelsLoading, setClearRemoteModelsLoading] = useState(false);
    const { showDeployName } = use(ProviderSettingsContext);

    const mobile = useIsMobile();
    const { pageTitleFontSize } = useDensityTokens();

    useEffect(() => {
      useAiInfraStore.setState({ modelSearchKeyword: '' });
    }, [provider]);

    return (
      <ProviderModelListToolbar>
        <Flexbox horizontal align={'center'} gap={8} justify={'space-between'} wrap={'wrap'}>
          <Flexbox horizontal align={'center'} gap={8}>
            <Text strong style={{ fontSize: pageTitleFontSize }}>
              {t('providerModels.list.title')}
            </Text>

            {/* Only meaningful once the list has loaded, so it waits rather
                than holding a skeleton next to the title. */}
            {!isLoading && hasRemoteModels && (
              <ActionIcon
                aria-label={t('providerModels.list.fetcher.clear')}
                disabled={!canManageProvider}
                icon={CircleX}
                loading={clearRemoteModelsLoading}
                size={'small'}
                title={canManageProvider ? t('providerModels.list.fetcher.clear') : undefined}
                onClick={async () => {
                  if (!canManageProvider) return;
                  setClearRemoteModelsLoading(true);
                  try {
                    await clearObtainedModels(provider);
                  } catch {
                    // The API client reports write errors.
                  } finally {
                    setClearRemoteModelsLoading(false);
                  }
                }}
              />
            )}
          </Flexbox>
          {isLoading ? (
            <Skeleton height={28} width={120} />
          ) : isEmpty ? null : (
            <Flexbox horizontal align={'center'} gap={8} wrap={'wrap'}>
              {!mobile && (
                <Search
                  value={searchKeyword}
                  onChange={(value) => {
                    useAiInfraStore.setState({ modelSearchKeyword: value });
                  }}
                />
              )}
              <Flexbox horizontal gap={4}>
                {showModelFetcher && (
                  <Tooltip title={canManageProvider ? undefined : reason}>
                    <Button
                      disabled={!canManageProvider}
                      icon={LucideRefreshCcwDot}
                      loading={fetchRemoteModelsLoading}
                      size={'small'}
                      onClick={async () => {
                        if (!canManageProvider) return;
                        setFetchRemoteModelsLoading(true);
                        try {
                          await fetchRemoteModelList(
                            provider,
                            systemAdmin
                              ? (changes, apply) => {
                                  confirmModal({
                                    content: (
                                      <Flexbox gap={8}>
                                        <Text>{t('common:admin.providerSyncCounts', changes)}</Text>
                                        {!!changes.missing && (
                                          <Text type="secondary">
                                            {t('common:admin.providerSyncMissingHint')}
                                          </Text>
                                        )}
                                      </Flexbox>
                                    ),
                                    onOk: apply,
                                    title: t('common:admin.providerSyncPreview'),
                                  });
                                }
                              : undefined,
                          );
                        } catch (error) {
                          console.error(error);

                          const errorMessage =
                            error instanceof Error
                              ? error.message
                              : t('providerModels.list.fetcher.errorFallback');

                          toast.error(
                            t('providerModels.list.fetcher.error', {
                              message: errorMessage,
                            }),
                          );
                        } finally {
                          setFetchRemoteModelsLoading(false);
                        }
                      }}
                    >
                      {fetchRemoteModelsLoading
                        ? t('providerModels.list.fetcher.fetching')
                        : t('providerModels.list.fetcher.fetch')}
                    </Button>
                  </Tooltip>
                )}
                {showAddNewModel && (
                  <Tooltip title={canManageProvider ? undefined : reason}>
                    <Button
                      aria-label={t('providerModels.list.addNew')}
                      disabled={!canManageProvider}
                      icon={PlusIcon}
                      size={'small'}
                      onClick={() => {
                        if (!canManageProvider) return;
                        createCreateNewModelModal({
                          existingModelIds: aiModelSelectors
                            .getAiProviderModelList(provider)(useAiInfraStore.getState())
                            .map((model) => model.id),
                          showDeployName,
                        });
                      }}
                    />
                  </Tooltip>
                )}
                <DropdownMenu
                  items={[
                    {
                      disabled: !canManageProvider,
                      key: 'reset',
                      label: t('providerModels.list.resetAll.title'),
                      onClick: async () => {
                        if (!canManageProvider) return;
                        confirmModal({
                          content: t('providerModels.list.resetAll.conform'),
                          onOk: async () => {
                            await clearModelsByProvider(provider);
                            toast.success(t('providerModels.list.resetAll.success'));
                          },
                          title: t('providerModels.list.resetAll.title'),
                        });
                      },
                    },
                  ]}
                >
                  <Button
                    aria-label={t('more', { ns: 'common' })}
                    icon={EllipsisVertical}
                    size="small"
                  />
                </DropdownMenu>
              </Flexbox>
            </Flexbox>
          )}
        </Flexbox>

        {mobile && (
          <Search
            value={searchKeyword}
            variant={'filled'}
            onChange={(value) => {
              useAiInfraStore.setState({ modelSearchKeyword: value });
            }}
          />
        )}
      </ProviderModelListToolbar>
    );
  },
);
export { ModelTitle };
