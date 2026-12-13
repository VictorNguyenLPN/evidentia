'use client';

import { Flexbox, highlighterThemes, mermaidThemes, Select, Tabs } from '@lobehub/ui';
import { Form, type FormGroupItem, useForm } from '@lobehub/ui/form';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useState } from 'react';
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

const styles = stylex.create({
  disclosure: { minWidth: 0, width: '100%' },
  preview: { marginBlockStart: 12, overflowX: 'auto' },
  summary: {
    color: cssVar.colorTextSecondary,
    cursor: 'pointer',
    fontSize: cssVar.fontSizeSM,
    paddingBlock: 4,
    width: 'fit-content',
  },
});

const ThemePreview = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation('setting');
  const [open, setOpen] = useState(false);

  return (
    <details
      {...stylex.props(styles.disclosure)}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary {...stylex.props(styles.summary)}>{t('settingConversation.themes.preview')}</summary>
      {open && <div {...stylex.props(styles.preview)}>{children}</div>}
    </details>
  );
};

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
          <Flexbox align="flex-start" gap={4}>
            <Tabs
              activeKey={transitionMode}
              items={[
                {
                  key: 'none',
                  label: t('settingChatAppearance.transitionMode.options.none.value'),
                },
                { key: 'fadeIn', label: t('settingChatAppearance.transitionMode.options.fadeIn') },
                { key: 'smooth', label: t('settingChatAppearance.transitionMode.options.smooth') },
              ]}
              onChange={(key) =>
                update({ transitionMode: key as UserGeneralConfig['transitionMode'] })
              }
            />
            <ThemePreview>
              <ChatTransitionPreview key={transitionMode} mode={transitionMode} />
            </ThemePreview>
          </Flexbox>
        ),
        label: (
          <SettingsSearchAnchor id="conversation-transition">
            {t('settingChatAppearance.transitionMode.title')}
          </SettingsSearchAnchor>
        ),
        layout: 'vertical',
      },
      {
        children: (
          <Flexbox align="flex-start" gap={4}>
            <Select
              classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
              label={t('settingChatAppearance.highlighterTheme.title')}
              style={{ width: 'min(100%, 240px)' }}
              value={highlighterTheme}
              options={highlighterThemes.map(({ displayName, id }) => ({
                label: displayName,
                value: id,
              }))}
              onChange={(value) => update({ highlighterTheme: value })}
            />
            <ThemePreview>
              <HighlighterPreview key={highlighterTheme} theme={highlighterTheme} />
            </ThemePreview>
          </Flexbox>
        ),
        label: (
          <SettingsSearchAnchor id="conversation-highlighter-theme">
            {t('settingChatAppearance.highlighterTheme.title')}
          </SettingsSearchAnchor>
        ),
        layout: 'vertical',
      },
      {
        children: (
          <Flexbox align="flex-start" gap={4}>
            <Select
              classNames={{ label: stylex.props(fieldLabelStyles.visuallyHidden).className }}
              label={t('settingChatAppearance.mermaidTheme.title')}
              style={{ width: 'min(100%, 240px)' }}
              value={mermaidTheme}
              options={mermaidThemes.map(({ displayName, id }) => ({
                label: displayName,
                value: id,
              }))}
              onChange={(value) => update({ mermaidTheme: value })}
            />
            <ThemePreview>
              <MermaidPreview key={mermaidTheme} theme={mermaidTheme} />
            </ThemePreview>
          </Flexbox>
        ),
        label: (
          <SettingsSearchAnchor id="conversation-mermaid-theme">
            {t('settingChatAppearance.mermaidTheme.title')}
          </SettingsSearchAnchor>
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
