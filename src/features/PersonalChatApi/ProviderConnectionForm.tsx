import {
  ActionIcon,
  Button,
  confirmModal,
  cssVar,
  Flexbox,
  Icon,
  Input,
  InputPassword,
  Select,
  stopPropagation,
  Switch,
  Text,
  Tooltip,
} from '@lobehub/ui';
import { useForm } from '@lobehub/ui/form';
import { InfoIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ModelIcon, ProviderCombine } from '@/components/LobeIcons';
import {
  PERSONAL_CHAT_ENDPOINTS,
  PERSONAL_CHAT_PROVIDERS,
  type PersonalChatProvider,
} from '@/const/personalChatApi';
import { ProviderToggle } from '@/features/Settings/provider/features/EnableSwitch';
import {
  ProviderConfigForm,
  ProviderConfigHelp,
  ProviderConfigTitle,
  ProviderEncryptionNote,
} from '@/features/Settings/provider/features/ProviderConfig/Frame';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

import { getPersonalBuiltinModels, personalProviderCards } from './modelCatalog';
import type { useProviderApiKey } from './useProviderApiKey';

interface ProviderConnectionFormProps {
  apiKey: ReturnType<typeof useProviderApiKey>;
  connection?: PersonalChatApiSettings['connections'][number];
  provider: PersonalChatProvider;
}

export const ProviderConnectionForm = ({
  apiKey,
  connection,
  provider,
}: ProviderConnectionFormProps) => {
  const { t } = useTranslation(['modelProvider', 'setting', 'common']);
  const form = useForm();
  const [model, setModel] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState<'check' | 'clear' | 'protocol' | 'toggle'>();
  const [passed, setPassed] = useState(false);
  const name = PERSONAL_CHAT_PROVIDERS[provider];
  const enabled = !!connection && !connection.disabled;
  const endpoint = PERSONAL_CHAT_ENDPOINTS[provider];
  const providerCard = personalProviderCards[provider];
  const apiKeyUrl = 'apiKeyUrl' in providerCard ? providerCard.apiKeyUrl : undefined;
  const fetchedIds = connection?.models.map(({ id }) => id) ?? [];
  const choices = Array.from(
    new Set([...fetchedIds, ...getPersonalBuiltinModels(provider).map(({ id }) => id)]),
  );
  const defaultChoices = fetchedIds.length > 0 ? fetchedIds : choices;
  const checkModel =
    (model && choices.includes(model) ? model : undefined) ??
    defaultChoices.find((id) => id === providerCard.checkModel) ??
    defaultChoices.find((id) => id !== 'openrouter/auto') ??
    defaultChoices[0];
  const canCheck = !!apiKey.draft.trim() || connection?.hasApiKey;

  const check = async () => {
    if (!canCheck || !checkModel || pending) return;
    setPending('check');
    setError(undefined);
    setPassed(false);
    try {
      await apiKey.save();
      await personalChatApiActions.checkModel({ model: checkModel, provider });
      setPassed(true);
    } catch (cause) {
      setError(cause);
    } finally {
      setPending(undefined);
    }
  };

  return (
    <ProviderConfigForm
      form={form}
      items={[
        {
          defaultActive: true,
          title: (
            <ProviderConfigTitle muted={!enabled}>
              <ProviderCombine provider={provider} size={24} title={name} />
              <ProviderConfigHelp provider={provider} />
            </ProviderConfigTitle>
          ),
          extra: (
            <Flexbox horizontal align="center" gap={8} onClick={stopPropagation}>
              <Tooltip title={t('personalChatApi.providerSwitchHint', { ns: 'setting' })}>
                <Icon color={cssVar.colorTextTertiary} icon={InfoIcon} size={16} />
              </Tooltip>
              <ProviderToggle
                disabled={!!pending}
                loading={pending === 'toggle'}
                provider={name}
                size="default"
                value={enabled}
                onChange={async (enabled) => {
                  setPending('toggle');
                  setError(undefined);
                  try {
                    await personalChatApiActions.setConnectionEnabled({ enabled, provider });
                  } catch (cause) {
                    setError(cause);
                  } finally {
                    setPending(undefined);
                  }
                }}
              />
            </Flexbox>
          ),
          children: [
            {
              label: t('providerModels.config.apiKey.title'),
              desc: connection?.hasApiKey ? (
                t('personalChatApi.replaceKeyHint', { ns: 'setting' })
              ) : apiKeyUrl ? (
                <Trans
                  i18nKey="providerModels.config.apiKey.descWithUrl"
                  ns="modelProvider"
                  values={{ name }}
                  components={[
                    <span key="0" />,
                    <span key="1" />,
                    <span key="2" />,
                    <a href={apiKeyUrl} key="3" rel="noreferrer" target="_blank" />,
                  ]}
                />
              ) : (
                t('providerModels.config.apiKey.desc', { name })
              ),
              children: (
                <Flexbox horizontal align="center" gap={4}>
                  <InputPassword
                    aria-label={t('providerModels.config.apiKey.title')}
                    autoComplete="new-password"
                    disabled={apiKey.saving || pending === 'check' || pending === 'clear'}
                    maxLength={2048}
                    placeholder={t('providerModels.config.apiKey.placeholder', { name })}
                    value={apiKey.draft}
                    onBlur={() => void apiKey.save().catch(() => undefined)}
                    onPressEnter={() => void apiKey.save().catch(() => undefined)}
                    onChange={(event) => {
                      apiKey.setDraft(event.target.value);
                      setPassed(false);
                    }}
                  />
                  {connection?.hasApiKey && (
                    <ActionIcon
                      aria-label={t('personalChatApi.clearKey', { ns: 'setting' })}
                      disabled={!!pending || apiKey.saving}
                      icon={Trash2Icon}
                      loading={pending === 'clear'}
                      title={t('personalChatApi.clearKey', { ns: 'setting' })}
                      onClick={() =>
                        confirmModal({
                          content: t('personalChatApi.clearKeyDescription', { ns: 'setting' }),
                          okButtonProps: { danger: true },
                          okText: t('delete', { ns: 'common' }),
                          title: t('personalChatApi.clearKey', { ns: 'setting' }),
                          onOk: async () => {
                            setPending('clear');
                            setPassed(false);
                            setError(undefined);
                            try {
                              await personalChatApiActions.saveApiKey({ apiKey: null, provider });
                              apiKey.setDraft('');
                            } catch (cause) {
                              setError(cause);
                            } finally {
                              setPending(undefined);
                            }
                          },
                        })
                      }
                    />
                  )}
                </Flexbox>
              ),
            },
            {
              label: t('providerModels.config.baseURL.title'),
              desc: t('personalChatApi.fixedEndpoint', { ns: 'setting' }),
              children: (
                <Input
                  readOnly
                  aria-label={t('providerModels.config.baseURL.title')}
                  title={endpoint}
                  value={endpoint}
                />
              ),
            },
            ...(provider === 'openai'
              ? [
                  {
                    label: t('providerModels.config.responsesApi.title'),
                    desc: t('providerModels.config.responsesApi.desc'),
                    minWidth: undefined,
                    children: (
                      <Switch
                        aria-label={t('providerModels.config.responsesApi.title')}
                        disabled={!!pending}
                        loading={pending === 'protocol'}
                        value={!!connection?.enableResponseApi}
                        onChange={async (enabled) => {
                          setPending('protocol');
                          setError(undefined);
                          setPassed(false);
                          try {
                            await personalChatApiActions.setResponseApiEnabled({ enabled });
                          } catch (cause) {
                            setError(cause);
                          } finally {
                            setPending(undefined);
                          }
                        }}
                      />
                    ),
                  },
                ]
              : []),
            {
              label: t('providerModels.config.checker.title'),
              desc: t('personalChatApi.checkDescription', { ns: 'setting' }),
              children: (
                <Flexbox gap={4}>
                  <Flexbox horizontal align="center" gap={8}>
                    <Select
                      showSearch
                      virtual
                      aria-label={t('personalChatApi.checkModel', { ns: 'setting' })}
                      disabled={!choices.length || pending === 'check'}
                      options={choices.map((id) => ({ label: id, value: id }))}
                      style={{ flex: 1, minWidth: 0 }}
                      value={checkModel}
                      optionRender={({ value }) => (
                        <Flexbox horizontal align="center" gap={6}>
                          <ModelIcon model={String(value)} size={20} />
                          {value}
                        </Flexbox>
                      )}
                      onChange={(id) => {
                        setModel(id);
                        setPassed(false);
                      }}
                    />
                    <Button
                      disabled={!!pending || !canCheck || !checkModel}
                      loading={pending === 'check'}
                      onClick={() => void check()}
                    >
                      {t('providerModels.config.checker.button')}
                    </Button>
                  </Flexbox>
                  {passed && (
                    <Text role="status" type="success">
                      {t('providerModels.config.checker.pass')}
                    </Text>
                  )}
                </Flexbox>
              ),
            },
            ...(error || apiKey.error
              ? [{ bare: true, children: <AsyncError error={error || apiKey.error} /> }]
              : []),
            { bare: true, children: <ProviderEncryptionNote personal /> },
          ],
        },
      ]}
    />
  );
};
