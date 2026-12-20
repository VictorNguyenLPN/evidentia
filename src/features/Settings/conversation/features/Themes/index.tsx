'use client';

import { highlighterThemes, mermaidThemes, Select, Tabs } from '@lobehub/ui';
import { Form, type FormGroupItem, useForm } from '@lobehub/ui/form';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

import { AutoSaveHint } from '@/components/Editor/AutoSaveHint';
import { ThemesSectionSkeleton } from '@/components/Skeleton/Settings/tabs/Conversation';
import { FORM_STYLE } from '@/const/layoutTokens';
import { fieldLabelStyles } from '@/features/Settings/features/fieldLabel';
import { SettingsSearchAnchor } from '@/features/SettingsSearch/anchor';
import { useSaveState } from '@/hooks/useSaveState';
import { useUserStore } from '@/store/user';
import { settingsSelectors } from '@/store/user/selectors';
import { type UserGeneralConfig } from '@/types/user/settings';

import { ChatTransitionPreview } from './ChatTransitionPreview';
import { HighlighterPreview } from './HighlighterPreview';
import { MermaidPreview } from './MermaidPreview';
import { PreviewRow } from './PreviewRow';

const Themes = () => {
  const { t } = useTranslation('setting');
  const [transitionMode, highlighterTheme, mermaidTheme] = useUserStore((s) => {
    const { general } = settingsSelectors.currentSettings(s);
    return [general.transitionMode, general.highlighterTheme, general.mermaidTheme] as const;
  });
  const [setSettings, isUserStateInit] = useUserStore((s) => [s.setSettings, s.isUserStateInit]);
  const { status, lastSavedAt, save, retry } = useSaveState();
  const form = useForm();

  if (!isUserStateInit) return <ThemesSectionSkeleton />;

  const update = (settings: Partial<UserGeneralConfig>) =>
    save(() => setSettings({ general: settings }));
  const group: FormGroupItem = {
    children: [
      {
        children: (
          <PreviewRow
            control={
              <Tabs
                activeKey={transitionMode}
                items={[
                  {
                    key: 'none',
                    label: t('settingChatAppearance.transitionMode.options.none.value'),
                  },
                  {
                    key: 'fadeIn',
                    label: t('settingChatAppearance.transitionMode.options.fadeIn'),
                  },
                  {
                    key: 'smooth',
                    label: t('settingChatAppearance.transitionMode.options.smooth'),
                  },
                ]}
                onChange={(key) =>
                  update({ transitionMode: key as UserGeneralConfig['transitionMode'] })
                }
              />
            }
            title={
              <SettingsSearchAnchor id="conversation-transition">
                {t('settingChatAppearance.transitionMode.title')}
              </SettingsSearchAnchor>
            }
          >
            <ChatTransitionPreview key={transitionMode} mode={transitionMode} />
          </PreviewRow>
        ),
        layout: 'vertical',
      },
      {
        children: (
          <PreviewRow
            wideControl
            control={
              <Select
                classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
                label={t('settingChatAppearance.highlighterTheme.title')}
                style={{ width: '100%' }}
                value={highlighterTheme}
                options={highlighterThemes.map(({ displayName, id }) => ({
                  label: displayName,
                  value: id,
                }))}
                onChange={(value) => update({ highlighterTheme: value })}
              />
            }
            title={
              <SettingsSearchAnchor id="conversation-highlighter-theme">
                {t('settingChatAppearance.highlighterTheme.title')}
              </SettingsSearchAnchor>
            }
          >
            <HighlighterPreview key={highlighterTheme} theme={highlighterTheme} />
          </PreviewRow>
        ),
        layout: 'vertical',
      },
      {
        children: (
          <PreviewRow
            wideControl
            control={
              <Select
                classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
                label={t('settingChatAppearance.mermaidTheme.title')}
                style={{ width: '100%' }}
                value={mermaidTheme}
                options={mermaidThemes.map(({ displayName, id }) => ({
                  label: displayName,
                  value: id,
                }))}
                onChange={(value) => update({ mermaidTheme: value })}
              />
            }
            title={
              <SettingsSearchAnchor id="conversation-mermaid-theme">
                {t('settingChatAppearance.mermaidTheme.title')}
              </SettingsSearchAnchor>
            }
          >
            <MermaidPreview key={mermaidTheme} theme={mermaidTheme} />
          </PreviewRow>
        ),
        layout: 'vertical',
      },
    ],
    extra: status !== 'idle' && (
      <AutoSaveHint lastUpdatedTime={lastSavedAt} saveStatus={status} onRetry={retry} />
    ),
    title: t('settingConversation.themes.title'),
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

export { Themes };
