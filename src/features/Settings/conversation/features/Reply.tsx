'use client';

import { BUILTIN_AGENT_SLUGS } from '@lobechat/builtin-agents';
import {
  PUBLIC_LAW_TOP_K,
  publicLawSearchModeSchema,
  publicLawTopKSchema,
  resolveChatUsageMode,
  resolvePublicLawSearchMode,
  resolvePublicLawTopK,
} from '@lobechat/types';
import { Flexbox, Select, Switch } from '@lobehub/ui';
import { Form, type FormGroupItem, useForm } from '@lobehub/ui/form';
import * as stylex from '@stylexjs/stylex';
import isEqual from 'fast-deep-equal';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { SWITCH_CONTROL } from '@/components/Skeleton/Settings/Section';
import {
  ReplySectionSkeleton,
  SearchAndRetrievalSectionSkeleton,
} from '@/components/Skeleton/Settings/tabs/Conversation';
import { FORM_STYLE } from '@/const/layoutTokens';
import { ChatUsageModePicker } from '@/features/ServiceModel/ChatUsageModePicker';
import { fieldLabelStyles } from '@/features/Settings/features/fieldLabel';
import { SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { useSaveState } from '@/hooks/useSaveState';
import { useCacheScope } from '@/libs/swr/useCacheScope';
import { localeOptions, normalizeLocale } from '@/locales/resources';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors, chatConfigByIdSelectors } from '@/store/agent/selectors';
import { useGlobalStore } from '@/store/global';
import { useUserStore } from '@/store/user';
import { authSelectors, settingsSelectors } from '@/store/user/selectors';
import { type LocaleMode } from '@/types/locale';
import { type UserGeneralConfig } from '@/types/user/settings';

const topKOptions = Array.from(
  { length: PUBLIC_LAW_TOP_K.max - PUBLIC_LAW_TOP_K.min + 1 },
  (_, index) => {
    const value = PUBLIC_LAW_TOP_K.min + index;
    return { label: String(value), value };
  },
);

type ConversationSection = 'reply' | 'retrieval';

/** Replies and retrieval share the existing pending and retry state. */
const Reply = memo(() => {
  const { t } = useTranslation('setting');
  const general = useUserStore((s) => settingsSelectors.currentSettings(s).general, isEqual);
  const [setSettings, isUserStateInit] = useUserStore((s) => [s.setSettings, s.isUserStateInit]);
  const isLogin = useUserStore(authSelectors.isLogin);
  const inboxId = useAgentStore(builtinAgentSelectors.inboxAgentId) ?? '';
  const scope = useCacheScope();
  const hasInboxConfig = useAgentStore((s) => !!inboxId && s.builtinAgentReplica.scope === scope);
  const searchEnabled = useAgentStore(chatConfigByIdSelectors.isEnableSearchById(inboxId));
  const useInitBuiltinAgent = useAgentStore((s) => s.useInitBuiltinAgent);
  const updateAgentChatConfig = useAgentStore((s) => s.updateAgentChatConfigById);
  const inbox = useInitBuiltinAgent(BUILTIN_AGENT_SLUGS.inbox, { isLogin });
  const { status: saveStatus, lastSavedAt, save: runSave, retry } = useSaveState();
  const [saveSection, setSaveSection] = useState<ConversationSection>('reply');
  const replyForm = useForm();
  const retrievalForm = useForm();

  if (!isUserStateInit) {
    return (
      <>
        <ReplySectionSkeleton />
        <SearchAndRetrievalSectionSkeleton />
      </>
    );
  }

  const save = (task: () => Promise<void>, section: ConversationSection = 'reply') => {
    setSaveSection(section);
    return runSave(task);
  };
  const update = (value: Partial<UserGeneralConfig>, section?: ConversationSection) =>
    save(() => setSettings({ general: value }), section);
  const saveHint = saveStatus !== 'idle' && (
    <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={saveStatus} onRetry={retry} />
  );

  const replyGroup: FormGroupItem = {
    children: [
      {
        children: (
          <ChatUsageModePicker
            disabled={saveStatus === 'saving'}
            value={resolveChatUsageMode(general)}
            label={
              <SettingsSearchAnchor id={'conversation-chat-usage-mode'}>
                {t('chatUsageMode.title')}
              </SettingsSearchAnchor>
            }
            onChange={(chatUsageMode) => update({ chatUsageMode })}
          />
        ),
        layout: 'vertical',
      },
      {
        children: (
          <Flexbox align="flex-end">
            <Flexbox width="min(100%, 240px)">
              <Select
                classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
                disabled={saveStatus === 'saving'}
                label={t('settingCommon.responseLanguage.title')}
                options={[
                  { label: t('settingCommon.responseLanguage.auto'), value: 'auto' },
                  ...localeOptions,
                ]}
                style={{
                  width: '100%',
                }}
                value={
                  general.responseLanguage ? normalizeLocale(general.responseLanguage) : 'auto'
                }
                onSelect={(value: LocaleMode) =>
                  save(async () => {
                    await setSettings({
                      general: { responseLanguage: value === 'auto' ? '' : value },
                    });
                    useGlobalStore.getState().switchLocale(value);
                  })
                }
              />
            </Flexbox>
          </Flexbox>
        ),
        desc: t('settingCommon.responseLanguage.desc'),
        label: (
          <SettingsSearchAnchor id={'conversation-response-language'}>
            {t('settingCommon.responseLanguage.title')}
          </SettingsSearchAnchor>
        ),
      },
      {
        children: (
          <Switch
            checked={general.enableAutoScrollOnStreaming ?? true}
            onChange={(checked) => update({ enableAutoScrollOnStreaming: checked })}
          />
        ),
        label: (
          <SettingsSearchAnchor id={'conversation-auto-scroll'}>
            {t('settingChatAppearance.autoScrollOnStreaming.title')}
          </SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
      {
        children: (
          <Switch
            checked={general.expandWorkflowWhileStreaming ?? false}
            onChange={(checked) => update({ expandWorkflowWhileStreaming: checked })}
          />
        ),
        label: (
          <SettingsSearchAnchor id={'conversation-workflow-expand'}>
            {t('settingChatAppearance.workflowStreamingExpand.title')}
          </SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
      {
        children: (
          <Switch
            checked={general.showImageReadPreview ?? true}
            onChange={(checked) => update({ showImageReadPreview: checked })}
          />
        ),
        desc: t('settingChatAppearance.showImageReadPreview.desc'),
        label: (
          <SettingsSearchAnchor id={'conversation-image-read-preview'}>
            {t('settingChatAppearance.showImageReadPreview.title')}
          </SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
    ],
    extra: saveSection === 'reply' && saveHint,
    title: t('settingConversation.reply.title'),
  };
  const retrievalGroup: FormGroupItem = {
    children: [
      {
        children: (
          <AsyncBoundary
            data={hasInboxConfig ? true : undefined}
            error={inbox.error}
            errorVariant={'inline'}
            isLoading={!hasInboxConfig && inbox.isLoading}
            loading={<SkeletonBar {...SWITCH_CONTROL} />}
            onRetry={inbox.mutate}
          >
            <Switch
              aria-label={t('settingConversation.webSearch.title')}
              checked={searchEnabled}
              disabled={!hasInboxConfig || saveStatus === 'saving'}
              onChange={(checked) =>
                save(
                  () =>
                    updateAgentChatConfig(
                      inboxId,
                      { searchMode: checked ? 'auto' : 'off' },
                      { rethrow: true, showErrorMessage: false },
                    ),
                  'retrieval',
                )
              }
            />
          </AsyncBoundary>
        ),
        desc: t('settingConversation.webSearch.desc'),
        label: (
          <SettingsSearchAnchor id={'conversation-web-search'}>
            {t('settingConversation.webSearch.title')}
          </SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
      {
        children: (
          <Flexbox align="flex-end">
            <Flexbox width="min(100%, 240px)">
              <Select
                classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
                disabled={saveStatus === 'saving'}
                label={t('settingConversation.publicLawSearch.title')}
                style={{ width: '100%' }}
                value={resolvePublicLawSearchMode(general)}
                options={publicLawSearchModeSchema.options.map((value) => ({
                  label: t(`settingConversation.publicLawSearch.${value}`),
                  value,
                }))}
                onChange={(value) => {
                  const mode = publicLawSearchModeSchema.safeParse(value);
                  if (mode.success) return update({ publicLawSearchMode: mode.data }, 'retrieval');
                }}
              />
            </Flexbox>
          </Flexbox>
        ),
        desc: t('settingConversation.publicLawSearch.desc'),
        label: (
          <SettingsSearchAnchor id={'conversation-public-law-search'}>
            {t('settingConversation.publicLawSearch.title')}
          </SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
      {
        children: (
          <Flexbox align="flex-end" width="100%">
            <Select
              showSearch
              classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
              disabled={saveStatus === 'saving'}
              label={t('settingConversation.publicLawTopK.title')}
              listHeight={280}
              options={topKOptions}
              placeholder={t('settingConversation.publicLawTopK.title')}
              style={{ width: 112 }}
              value={resolvePublicLawTopK(general)}
              onSelect={(value) => {
                const topK = publicLawTopKSchema.safeParse(value);
                if (topK.success) return update({ publicLawTopK: topK.data }, 'retrieval');
              }}
            />
          </Flexbox>
        ),
        desc: t('settingConversation.publicLawTopK.desc'),
        label: (
          <SettingsSearchAnchor id={'conversation-public-law-top-k'}>
            {t('settingConversation.publicLawTopK.title')}
          </SettingsSearchAnchor>
        ),
        minWidth: undefined,
      },
    ],
    extra: saveSection === 'retrieval' && saveHint,
    title: t('settingConversation.searchAndRetrieval.title'),
  };

  return (
    <>
      <Form
        collapsible={false}
        form={replyForm}
        items={[replyGroup]}
        itemsType={'group'}
        variant={'filled'}
        {...FORM_STYLE}
      />
      <Form
        collapsible={false}
        form={retrievalForm}
        items={[retrievalGroup]}
        itemsType={'group'}
        variant={'filled'}
        {...FORM_STYLE}
      />
    </>
  );
});

Reply.displayName = 'ConversationReply';

export { Reply };
