import { EVIDENTIA_SERVICE_MODEL_ROLES } from '@lobechat/types';
import {
  Button,
  Drawer,
  Flexbox,
  Icon,
  List,
  SearchBar,
  Select,
  type SelectOption,
  Text,
} from '@lobehub/ui';
import { Form, useForm } from '@lobehub/ui/form';
import * as stylex from '@stylexjs/stylex';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { FORM_STYLE } from '@/const/layoutTokens';
import {
  PERSONAL_CHAT_PROVIDER_IDS,
  PERSONAL_CHAT_PROVIDERS,
  type PersonalChatSelection,
  type PersonalModelRole,
} from '@/const/personalChatApi';
import { getPersonalBuiltinCatalog, personalModelSupportsRole } from '@/const/personalModelCatalog';
import { ModelLabel } from '@/features/ServiceModel/ServiceModelForm/ModelLabel';
import { fieldLabelStyles } from '@/features/Settings/features/fieldLabel';
import { SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useSaveState } from '@/hooks/useSaveState';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

const SYSTEM_VALUE = 'system';
const optionValue = ({ model, provider }: PersonalChatSelection) => `${provider}:${model}`;
const matchesModel = (input: string, option: SelectOption<string>) =>
  `${option.title ?? ''} ${option.value}`.toLowerCase().includes(input.trim().toLowerCase());

interface TaskModelPickerProps {
  disabled?: boolean;
  onChange: (value: string) => void;
  options: SelectOption<string>[];
  role: PersonalModelRole;
  value?: string;
}

const TaskModelPicker = ({ disabled, onChange, options, role, value }: TaskModelPickerProps) => {
  const { t } = useTranslation(['setting', 'common', 'modelProvider']);
  const mobile = useIsMobileWeb();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const title = t(`serviceModel.role.${role}.title`);
  const placeholder = t('serviceModel.tierPicker');

  if (!mobile)
    return (
      <Select
        showSearch
        classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
        disabled={disabled}
        filterOption={matchesModel}
        label={title}
        options={options}
        placeholder={placeholder}
        style={{ minWidth: 0 }}
        value={value}
        onChange={(next) => typeof next === 'string' && onChange(next)}
      />
    );

  const searchLabel = t('providerModels.list.search', { ns: 'modelProvider' });
  const filtered = open ? options.filter((option) => matchesModel(search, option)) : [];
  return (
    <>
      <Button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={title}
        disabled={disabled}
        style={{ justifyContent: 'space-between', minHeight: 48, minWidth: 0 }}
        onClick={() => {
          setSearch('');
          setOpen(true);
        }}
      >
        {options.find((option) => option.value === value)?.label ?? placeholder}
        <Icon icon={ChevronDown} size={16} />
      </Button>
      <Drawer
        height="75dvh"
        open={open}
        placement="bottom"
        title={title}
        onClose={() => setOpen(false)}
      >
        <Flexbox gap={12}>
          <SearchBar
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={search}
            onInputChange={setSearch}
          />
          {filtered.length ? (
            <List
              activeKey={value}
              items={filtered.map(({ disabled, label, value }) => ({
                disabled,
                key: value,
                label,
              }))}
              onClick={({ key }) => {
                setOpen(false);
                onChange(String(key));
              }}
            />
          ) : (
            <Text type="secondary">{t('cmdk.noResults', { ns: 'common' })}</Text>
          )}
        </Flexbox>
      </Drawer>
    </>
  );
};

const modelOptions = (
  role: PersonalModelRole,
  connections: PersonalChatApiSettings['connections'],
) =>
  PERSONAL_CHAT_PROVIDER_IDS.flatMap((provider) => {
    const connection = connections.find((item) => item.provider === provider);
    const catalog = getPersonalBuiltinCatalog(provider);
    const models = new Map<string, string>();
    for (const card of catalog) {
      if (personalModelSupportsRole(card, role)) models.set(card.id, card.displayName ?? card.id);
    }
    if (role === 'llm' || role === 'flash') {
      for (const { id, name } of [
        ...(connection?.models ?? []),
        ...(connection?.customModels ?? []),
      ]) {
        if (!catalog.some((card) => card.id === id)) models.set(id, name);
      }
    }
    for (const { id, enabled } of connection?.modelOverrides ?? []) {
      if (!enabled) models.delete(id);
    }
    const name = PERSONAL_CHAT_PROVIDERS[provider];
    return Array.from(models, ([model, title]) => ({
      label: <ModelLabel hint={name} model={model} name={title} />,
      selection: { model, provider },
      title: `${title} ${name}`,
      value: optionValue({ model, provider }),
    }));
  });

export const TaskModels = ({
  disabled,
  settings,
}: {
  disabled?: boolean;
  settings: PersonalChatApiSettings;
}) => {
  const { t } = useTranslation('setting');
  const form = useForm();
  const { status, lastSavedAt, save, retry } = useSaveState();
  const [saveRole, setSaveRole] = useState<PersonalModelRole>();

  return (
    <Form
      collapsible={false}
      form={form}
      itemsType="group"
      variant="filled"
      items={EVIDENTIA_SERVICE_MODEL_ROLES.map((role) => {
        const choices = modelOptions(role, settings.connections);
        const current = role === 'llm' ? settings.selection : settings.taskModels?.[role];
        const value = current ? optionValue(current) : undefined;
        const systemLabel = t('personalChatApi.useSystemModel');
        const options: SelectOption<string>[] =
          role === 'llm'
            ? [...choices]
            : [{ label: systemLabel, title: systemLabel, value: SYSTEM_VALUE }, ...choices];
        if (current && !choices.some((choice) => choice.value === value)) {
          options.push({
            disabled: true,
            label: (
              <ModelLabel
                hint={PERSONAL_CHAT_PROVIDERS[current.provider]}
                model={current.model}
                name={current.model}
              />
            ),
            value: optionValue(current),
          });
        }
        return {
          children: (
            <Flexbox paddingBlock={12}>
              <TaskModelPicker
                disabled={disabled || status === 'saving'}
                options={options}
                role={role}
                value={value ?? (role === 'llm' ? undefined : SYSTEM_VALUE)}
                onChange={(next) => {
                  const choice = choices.find((item) => item.value === next);
                  if (!choice && next !== SYSTEM_VALUE) return;
                  setSaveRole(role);
                  void save(async () => {
                    await personalChatApiActions.setRoleModel({
                      role,
                      selection: choice?.selection ?? null,
                    });
                  });
                }}
              />
            </Flexbox>
          ),
          desc: t(`serviceModel.role.${role}.desc`),
          extra:
            role === saveRole ? (
              <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
            ) : undefined,
          title: (
            <SettingsSearchAnchor id={`service-model-${role}`}>
              {t(`serviceModel.role.${role}.title`)}
            </SettingsSearchAnchor>
          ),
        };
      })}
      {...FORM_STYLE}
    />
  );
};
