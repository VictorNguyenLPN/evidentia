import {
  ActionIcon,
  confirmModal,
  copyToClipboard,
  cssVar,
  Flexbox,
  Switch,
  Tag,
  Text,
  toast,
} from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { LucidePencil, TrashIcon } from 'lucide-react';
import { type AiProviderModelListItem } from 'model-bank';
import { AiModelSourceEnum } from 'model-bank/aiModel';
import React, { memo, use } from 'react';
import { useTranslation } from 'react-i18next';

import { ModelInfoTags } from '@/components/ModelSelect';
import { NewModelBadgeI18n as NewModelBadge } from '@/components/ModelSelect/NewModelBadge';
import { RoutingBadge } from '@/components/ModelSelect/RoutingBadge';
import { usePermission } from '@/hooks/usePermission';
import { aiModelSelectors, useAiInfraStore } from '@/store/aiInfra';
import { useInterfaceDensity } from '@/styles/density';

import { createModelConfigModal } from './ModelConfigModal';
import { formatModelPricingLabels } from './pricingLabels';
import { ProviderSettingsContext } from './ProviderSettingsContext';
import { ProviderModelRow } from './Row';

const styles = stylex.create({
  config: {
    opacity: {
      'default': 0,
      ':focus-within': 1,
      [stylex.when.ancestor(':hover')]: 1,
      '@media (hover: none)': 1,
    },
    transition: 'all 100ms ease-in-out',
  },
});

interface ModelItemProps extends AiProviderModelListItem {
  enabled: boolean;
  id: string;
  isAzure?: boolean;
  releasedAt?: string;
  removed?: boolean;
}

const ModelItem = memo<ModelItemProps>(
  ({
    displayName,
    id,
    enabled,
    // removed,
    releasedAt,
    pricing,
    source,
    contextWindowTokens,
    abilities,
    type,
  }) => {
    const { t } = useTranslation(['modelProvider', 'components', 'models', 'common']);
    const { modelEditable, showDeployName } = use(ProviderSettingsContext);
    const { allowed: canManageProvider, reason } = usePermission('manage_provider_key');
    const compact = useInterfaceDensity() === 'compact';

    const [activeAiProvider, isModelLoading, toggleModelEnabled, removeAiModel] = useAiInfraStore(
      (s) => [
        s.activeAiProvider,
        aiModelSelectors.isModelLoading(id)(s),
        s.toggleModelEnabled,
        s.removeAiModel,
      ],
    );

    const content = [
      releasedAt && t('providerModels.item.releasedAt', { releasedAt }),
      ...formatModelPricingLabels(type, pricing, t),
    ].filter(Boolean) as string[];

    const copyModelId = async () => {
      await copyToClipboard(id);
      toast.success(t('copySuccess', { ns: 'common' }));
    };

    const NewTag = <NewModelBadge releasedAt={releasedAt} />;

    const ModelIdTag = (
      <Tag style={{ cursor: 'pointer', marginRight: 0 }} onClick={copyModelId}>
        {id}
      </Tag>
    );

    const canToggle = modelEditable || type !== 'embedding';

    const EnableSwitch = canToggle ? (
      <Switch
        aria-label={t('providerModels.item.enable', { model: displayName || id })}
        checked={enabled}
        disabled={!canManageProvider || isModelLoading}
        loading={isModelLoading}
        size={'small'}
        onChange={async (e) => {
          if (!canManageProvider || isModelLoading) return;
          try {
            await toggleModelEnabled({ enabled: e, id, source, type });
          } catch {
            // The API client reports write errors.
          }
        }}
      />
    ) : null;

    const Actions =
      modelEditable &&
      ((style?: React.CSSProperties) => (
        <Flexbox horizontal className={stylex.props(styles.config).className} style={style}>
          <ActionIcon
            aria-label={t('providerModels.item.config')}
            disabled={!canManageProvider}
            icon={LucidePencil}
            size={'small'}
            title={canManageProvider ? t('providerModels.item.config') : reason}
            onClick={(e) => {
              e.stopPropagation();
              if (!canManageProvider) return;
              createModelConfigModal({ id, showDeployName });
            }}
          />
          {source !== AiModelSourceEnum.Builtin && (
            <ActionIcon
              aria-label={t('providerModels.item.delete.title')}
              disabled={!canManageProvider}
              icon={TrashIcon}
              size={'small'}
              title={canManageProvider ? t('providerModels.item.delete.title') : reason}
              onClick={() => {
                if (!canManageProvider) return;
                confirmModal({
                  cancelText: t('cancel', { ns: 'common' }),
                  content: t('providerModels.item.delete.confirm', {
                    displayName: displayName || id,
                  }),
                  okButtonProps: {
                    danger: true,
                  },
                  okText: t('delete', { ns: 'common' }),
                  onOk: async () => {
                    await removeAiModel(id, activeAiProvider!);
                    toast.success(t('providerModels.item.delete.success'));
                  },
                  title: t('providerModels.item.delete.title'),
                });
              }}
            />
          )}
        </Flexbox>
      ));

    return (
      <ProviderModelRow
        action={EnableSwitch}
        desktopActions={Actions && Actions()}
        inline={<RoutingBadge id={id} provider={activeAiProvider} />}
        mobileActions={Actions && Actions({ opacity: 1 })}
        model={id}
        name={displayName || id}
        description={
          content.length > 0 && (
            <Text
              style={{
                color: cssVar.colorTextSecondary,
                fontSize: 12,
                lineHeight: compact ? '16px' : undefined,
                marginBottom: 0,
              }}
            >
              {content.join(' · ')}
            </Text>
          )
        }
        info={
          <ModelInfoTags placement="top" {...abilities} contextWindowTokens={contextWindowTokens} />
        }
        tags={
          <>
            {ModelIdTag}
            {NewTag}
          </>
        }
      />
    );
  },
);

export { ModelItem };
