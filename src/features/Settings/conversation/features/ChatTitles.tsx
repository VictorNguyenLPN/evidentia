'use client';

import { Switch } from '@lobehub/ui';
import { Form, type FormGroupItem, useForm } from '@lobehub/ui/form';
import { useTranslation } from 'react-i18next';

import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { ChatTitlesSectionSkeleton } from '@/components/Skeleton/Settings/tabs/Conversation';
import { FORM_STYLE } from '@/const/layoutTokens';
import { SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { useSaveState } from '@/hooks/useSaveState';
import { useUserStore } from '@/store/user';
import { userGeneralSettingsSelectors } from '@/store/user/selectors';

export const ChatTitles = () => {
  const { t } = useTranslation('setting');
  const enabled = useUserStore(userGeneralSettingsSelectors.enableAutoChatTitle);
  const [setSettings, isUserStateInit] = useUserStore((s) => [s.setSettings, s.isUserStateInit]);
  const { status, lastSavedAt, save, retry } = useSaveState();
  const form = useForm();

  if (!isUserStateInit) return <ChatTitlesSectionSkeleton />;

  const label = t('settingConversation.chatTitles.rename.title');
  const group: FormGroupItem = {
    children: [
      {
        children: (
          <Switch
            aria-label={label}
            checked={enabled}
            disabled={status === 'saving'}
            onChange={(enableAutoChatTitle) =>
              save(() => setSettings({ general: { enableAutoChatTitle } }))
            }
          />
        ),
        desc: t('settingConversation.chatTitles.rename.desc'),
        label: (
          <SettingsSearchAnchor id="conversation-auto-chat-title">{label}</SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
    ],
    extra: status !== 'idle' && (
      <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
    ),
    title: t('settingConversation.chatTitles.title'),
  };

  return (
    <Form
      collapsible={false}
      form={form}
      items={[group]}
      itemsType="group"
      variant="filled"
      {...FORM_STYLE}
    />
  );
};
