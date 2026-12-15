import {
  ActionIcon,
  Button,
  confirmModal,
  copyToClipboard,
  cssVar,
  DropdownMenu,
  Flexbox,
  Icon,
  Input,
  Modal,
  Switch,
  Tag,
  Text,
  toast,
} from '@lobehub/ui';
import {
  ArrowDownUpIcon,
  CircleXIcon,
  EllipsisVertical,
  Grid3x3Icon,
  LucideRefreshCcwDot,
  MessageSquareTextIcon,
  PencilIcon,
  PlusIcon,
  ToggleLeft,
  Trash2Icon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { ModelInfoTags } from '@/components/ModelSelect';
import { NewModelBadgeI18n } from '@/components/ModelSelect/NewModelBadge';
import type { PersonalChatProvider } from '@/const/personalChatApi';
import {
  ProviderModelListFrame,
  ProviderModelListToolbar,
  ProviderModelTabs,
} from '@/features/Settings/provider/features/ModelList/Frame';
import { Search } from '@/features/Settings/provider/features/ModelList/ModelTitle/Search';
import { formatModelPricingLabels } from '@/features/Settings/provider/features/ModelList/pricingLabels';
import { ProviderModelRow } from '@/features/Settings/provider/features/ModelList/Row';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';
import { useDensityTokens } from '@/styles/density';

import { getPersonalBuiltinModels } from './modelCatalog';
import type { useProviderApiKey } from './useProviderApiKey';

interface ProviderModelListProps {
  apiKey: ReturnType<typeof useProviderApiKey>;
  connection?: PersonalChatApiSettings['connections'][number];
  provider: PersonalChatProvider;
}

export const ProviderModelList = ({ apiKey, connection, provider }: ProviderModelListProps) => {
  const { t } = useTranslation(['modelProvider', 'setting', 'common']);
  const { pageTitleFontSize } = useDensityTokens();
  const mobile = useIsMobile();
  const [keyword, setKeyword] = useState('');
  const [tab, setTab] = useState('all');
  const [sort, setSort] = useState<'default' | 'alphabetical' | 'descending'>('default');
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftId, setDraftId] = useState('');
  const [draftName, setDraftName] = useState('');
  const modelInputId = useId();
  const nameInputId = useId();

  const builtin = getPersonalBuiltinModels(provider);
  const catalog = new Map(builtin.map((model) => [model.id, model]));
  const overrides = new Map(connection?.modelOverrides?.map(({ id, enabled }) => [id, enabled]));
  const verified = new Set(connection?.models.map(({ id }) => id));
  const customIds = new Set(connection?.customModels?.map(({ id }) => id));
  const entries = new Map(builtin.map(({ displayName, id }) => [id, displayName || id]));
  for (const { id, name } of connection?.models ?? []) entries.set(id, name);
  for (const { id, name } of connection?.customModels ?? []) entries.set(id, name);
  const query = keyword.toLowerCase().trim();
  const matches = [...entries]
    .filter(([id, name]) => [id, name].some((value) => value.toLowerCase().includes(query)))
    .map(([id, name]) => ({
      enabled: overrides.get(id) ?? (verified.has(id) || (catalog.get(id)?.enabled ?? false)),
      id,
      name,
    }));
  const enabled = matches.filter((item) => item.enabled);
  const disabled = matches.filter((item) => !item.enabled);
  if (sort !== 'default')
    disabled.sort((a, b) =>
      sort === 'alphabetical' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name),
    );

  const run = async (key: string, operation: () => Promise<unknown>) => {
    setPending(key);
    setError(undefined);
    try {
      await operation();
    } catch (cause) {
      setError(cause);
    } finally {
      setPending(undefined);
    }
  };

  const toggle = (modelIds: string[], enabled: boolean) =>
    run(modelIds.length === 1 ? modelIds[0] : 'batch', () =>
      personalChatApiActions.setModelsEnabled({ enabled, modelIds, provider }),
    );

  const row = ({ id, name, enabled }: (typeof matches)[number]) => {
    const config = catalog.get(id);
    const release =
      config?.releasedAt && t('providerModels.item.releasedAt', { releasedAt: config.releasedAt });
    const details = [release, ...formatModelPricingLabels('chat', config?.pricing, t)]
      .filter(Boolean)
      .join(' · ');
    const actions = customIds.has(id) && (
      <Flexbox horizontal gap={4}>
        <ActionIcon
          aria-label={t('providerModels.item.config')}
          disabled={!!pending}
          icon={PencilIcon}
          size="small"
          title={t('providerModels.item.config')}
          onClick={() => {
            setDraftId(id);
            setDraftName(name);
            setError(undefined);
            setEditing(true);
            setAddOpen(true);
          }}
        />
        <ActionIcon
          aria-label={t('providerModels.item.delete.title')}
          disabled={!!pending}
          icon={Trash2Icon}
          size="small"
          title={t('providerModels.item.delete.title')}
          onClick={() =>
            confirmModal({
              content: t('providerModels.item.delete.confirm', { displayName: name }),
              okButtonProps: { danger: true },
              okText: t('delete', { ns: 'common' }),
              title: t('providerModels.item.delete.title'),
              onOk: () =>
                run('remove', () =>
                  personalChatApiActions.removeCustomModel({ model: id, provider }),
                ),
            })
          }
        />
      </Flexbox>
    );
    return (
      <ProviderModelRow
        desktopActions={actions}
        key={id}
        mobileActions={actions}
        model={id}
        name={name}
        action={
          <Switch
            aria-label={t('personalChatApi.enableModel', { model: name, ns: 'setting' })}
            checked={enabled}
            disabled={!!pending}
            loading={pending === id}
            size="small"
            onChange={(enabled) => void toggle([id], enabled)}
          />
        }
        description={
          details && (
            <Text style={{ color: cssVar.colorTextSecondary, fontSize: 12, marginBottom: 0 }}>
              {details}
            </Text>
          )
        }
        info={
          config && (
            <ModelInfoTags
              placement="top"
              {...config.abilities}
              contextWindowTokens={config.contextWindowTokens}
            />
          )
        }
        tags={
          <>
            <Tag
              style={{
                cursor: 'pointer',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              onClick={async () => {
                await copyToClipboard(id);
                toast.success(t('copySuccess', { ns: 'common' }));
              }}
            >
              {id}
            </Tag>
            <NewModelBadgeI18n releasedAt={config?.releasedAt} />
          </>
        }
      />
    );
  };

  const search = (
    <Search value={keyword} variant={mobile ? 'filled' : undefined} onChange={setKeyword} />
  );
  const createTitle = t('providerModels.createNew.title');

  return (
    <ProviderModelListFrame>
      <ProviderModelListToolbar>
        <Flexbox horizontal align="center" gap={8} justify="space-between" wrap="wrap">
          <Flexbox horizontal align="center" gap={8}>
            <Text strong style={{ fontSize: pageTitleFontSize }}>
              {t('providerModels.list.title')}
            </Text>
            {verified.size > 0 && (
              <ActionIcon
                aria-label={t('providerModels.list.fetcher.clear')}
                disabled={!!pending}
                icon={CircleXIcon}
                loading={pending === 'clear'}
                size="small"
                title={t('providerModels.list.fetcher.clear')}
                onClick={() =>
                  void run('clear', () => personalChatApiActions.clearFetchedModels({ provider }))
                }
              />
            )}
          </Flexbox>
          <Flexbox horizontal align="center" gap={8} wrap="wrap">
            {!mobile && search}
            <Flexbox horizontal gap={4}>
              <Button
                disabled={!!pending || (!connection?.hasApiKey && !apiKey.draft.trim())}
                icon={LucideRefreshCcwDot}
                loading={pending === 'fetch'}
                size="small"
                onClick={() =>
                  void run('fetch', async () => {
                    await apiKey.save();
                    await personalChatApiActions.refreshConnection({ provider });
                  })
                }
              >
                {t(
                  pending === 'fetch'
                    ? 'providerModels.list.fetcher.fetching'
                    : 'providerModels.list.fetcher.fetch',
                )}
              </Button>
              <Button
                aria-label={createTitle}
                disabled={!!pending}
                icon={PlusIcon}
                size="small"
                title={createTitle}
                onClick={() => {
                  setDraftName('');
                  setDraftId('');
                  setError(undefined);
                  setEditing(false);
                  setAddOpen(true);
                }}
              />
              <DropdownMenu
                items={[
                  {
                    disabled: !!pending || !(overrides.size || connection?.customModels?.length),
                    key: 'reset',
                    label: t('providerModels.list.resetAll.title'),
                    onClick: () =>
                      confirmModal({
                        content: t('providerModels.list.resetAll.conform'),
                        title: t('providerModels.list.resetAll.title'),
                        onOk: () =>
                          run('reset', () => personalChatApiActions.resetModels({ provider })),
                      }),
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
        </Flexbox>
        {mobile && search}
      </ProviderModelListToolbar>
      {!!error && !addOpen && <AsyncError error={error} />}
      <Flexbox>
        <ProviderModelTabs
          activeKey={tab}
          items={[
            {
              icon: <Icon icon={Grid3x3Icon} size={16} />,
              key: 'all',
              label: `${t('providerModels.tabs.all')} (${matches.length})`,
            },
            {
              icon: <Icon icon={MessageSquareTextIcon} size={16} />,
              key: 'chat',
              label: `${t('providerModels.tabs.chat')} (${matches.length})`,
            },
          ]}
          onChange={setTab}
        />
        {!matches.length ? (
          <Text type="secondary">{t('menu.notFound')}</Text>
        ) : (
          <>
            <Flexbox horizontal align="center" justify="space-between">
              <Text fontSize={12} type="secondary">
                {t('providerModels.list.enabled')}
              </Text>
              {enabled.length > 0 && (
                <ActionIcon
                  aria-label={t('providerModels.list.enabledActions.disableAll')}
                  disabled={!!pending}
                  icon={ToggleLeft}
                  size="small"
                  title={t('providerModels.list.enabledActions.disableAll')}
                  onClick={() =>
                    void toggle(
                      enabled.map(({ id }) => id),
                      false,
                    )
                  }
                />
              )}
            </Flexbox>
            {enabled.length ? (
              <Flexbox gap={2}>{enabled.map(row)}</Flexbox>
            ) : (
              <Text style={{ fontSize: 12, padding: 12, textAlign: 'center' }} type="secondary">
                {t('providerModels.list.enabledEmpty')}
              </Text>
            )}
            {disabled.length > 0 && (
              <Flexbox gap={2}>
                <Flexbox horizontal align="center" justify="space-between">
                  <Text fontSize={12} type="secondary">
                    {t('providerModels.list.disabled')}
                  </Text>
                  {disabled.length > 1 && (
                    <DropdownMenu
                      items={[
                        {
                          key: 'default',
                          label: t('providerModels.list.disabledActions.sortDefault'),
                          onClick: () => setSort('default'),
                        },
                        {
                          key: 'alphabetical',
                          label: t('providerModels.list.disabledActions.sortAlphabetical'),
                          onClick: () => setSort('alphabetical'),
                        },
                        {
                          key: 'descending',
                          label: t('providerModels.list.disabledActions.sortAlphabeticalDesc'),
                          onClick: () => setSort('descending'),
                        },
                      ]}
                    >
                      <ActionIcon
                        aria-label={t('providerModels.list.disabledActions.sort')}
                        icon={ArrowDownUpIcon}
                        size="small"
                        title={t('providerModels.list.disabledActions.sort')}
                      />
                    </DropdownMenu>
                  )}
                </Flexbox>
                {disabled.map(row)}
              </Flexbox>
            )}
          </>
        )}
      </Flexbox>
      {addOpen && (
        <Modal
          open
          closable={!pending}
          keyboard={!pending}
          maskClosable={false}
          title={editing ? t('providerModels.item.config') : createTitle}
          footer={
            <Flexbox horizontal gap={8} justify="flex-end">
              <Button disabled={!!pending} onClick={() => setAddOpen(false)}>
                {t('cancel', { ns: 'common' })}
              </Button>
              <Button
                loading={!!pending}
                type="primary"
                disabled={
                  !draftId.trim() || !draftName.trim() || (!editing && entries.has(draftId.trim()))
                }
                onClick={() =>
                  void run('add', async () => {
                    const write = editing
                      ? personalChatApiActions.updateCustomModel
                      : personalChatApiActions.addModel;
                    await write({ model: { id: draftId, name: draftName }, provider });
                    setAddOpen(false);
                  })
                }
              >
                {editing ? t('save', { ns: 'common' }) : t('providerModels.list.addNew')}
              </Button>
            </Flexbox>
          }
          onCancel={() => {
            if (!pending) {
              setAddOpen(false);
              setError(undefined);
            }
          }}
        >
          <ModalBody>
            <ModalSection
              heading={t('providerModels.item.modelConfig.id.title')}
              labelFor={modelInputId}
            >
              <Input
                id={modelInputId}
                maxLength={150}
                placeholder={t('providerModels.item.modelConfig.id.placeholder')}
                readOnly={editing}
                value={draftId}
                onChange={(event) => setDraftId(event.target.value)}
              />
              {!editing && entries.has(draftId.trim()) && (
                <Text type="danger">{t('providerModels.item.modelConfig.id.duplicate')}</Text>
              )}
            </ModalSection>
            <ModalSection
              heading={t('providerModels.item.modelConfig.displayName.title')}
              labelFor={nameInputId}
            >
              <Input
                id={nameInputId}
                maxLength={250}
                placeholder={t('providerModels.item.modelConfig.displayName.placeholder')}
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
              />
            </ModalSection>
            {!!error && <AsyncError error={error} />}
          </ModalBody>
        </Modal>
      )}
    </ProviderModelListFrame>
  );
};
