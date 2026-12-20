'use client';

import { cssVar, Flexbox, Text } from '@lobehub/ui';

import { PreviewRow } from '@/features/Settings/conversation/features/Themes/PreviewRow';
import { isMobileSurface } from '@/utils/mobileSurface';

import { SkeletonBar } from '../../Bar';
import { SettingsFormSkeleton, SWITCH_CONTROL } from '../Section';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

const WIDE_SELECT = (
  <Flexbox horizontal justify={'flex-end'} width={'100%'}>
    <SkeletonBar height={32} width={'min(100%, 240px)'} />
  </Flexbox>
);

/** Replies: AI usage mode, reply language, and switches for what a running turn shows. */
export const ReplySectionSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: (
                <Flexbox gap={8}>
                  <Flexbox gap={6}>
                    <Text fontSize={13} lineHeight={1.5} type={'secondary'} weight={500}>
                      {text('chatUsageMode.title', 88, 13)}
                    </Text>
                    <SkeletonBar height={40} radius={cssVar.borderRadiusLG} />
                  </Flexbox>
                  <Flexbox height={22} justify={'center'}>
                    <SkeletonBar height={12} width={'min(100%, 360px)'} />
                  </Flexbox>
                </Flexbox>
              ),
              label: null,
              layout: 'vertical',
            },
            {
              control: WIDE_SELECT,
              desc: text('settingCommon.responseLanguage.desc', 260, 12),
              label: text('settingCommon.responseLanguage.title', 64, 14),
            },
            {
              control: SWITCH_CONTROL,
              label: text('settingChatAppearance.autoScrollOnStreaming.title', 120, 14),
              minWidth: undefined,
            },
            {
              control: SWITCH_CONTROL,
              label: text('settingChatAppearance.workflowStreamingExpand.title', 120, 14),
              minWidth: undefined,
            },
            {
              control: SWITCH_CONTROL,
              desc: text('settingChatAppearance.showImageReadPreview.desc', 360, 12),
              label: text('settingChatAppearance.showImageReadPreview.title', 120, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingConversation.reply.title', 48),
        },
      ]}
    />
  );
};

export const SearchAndRetrievalSectionSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: SWITCH_CONTROL,
              desc: text('settingConversation.webSearch.desc', 320, 12),
              label: text('settingConversation.webSearch.title', 100, 14),
              minWidth: undefined,
            },
            {
              control: WIDE_SELECT,
              desc: text('settingConversation.publicLawSearch.desc', 320, 12),
              label: text('settingConversation.publicLawSearch.title', 110, 14),
              minWidth: undefined,
            },
            {
              control: (
                <Flexbox horizontal justify={'flex-end'} width={'100%'}>
                  <SkeletonBar height={32} width={112} />
                </Flexbox>
              ),
              desc: text('settingConversation.publicLawTopK.desc', 320, 12),
              label: text('settingConversation.publicLawTopK.title', 115, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingConversation.searchAndRetrieval.title', 140),
        },
      ]}
    />
  );
};

export const ChatTitlesSectionSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: SWITCH_CONTROL,
              desc: text('settingConversation.chatTitles.rename.desc', 320, 12),
              label: text('settingConversation.chatTitles.rename.title', 160, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingConversation.chatTitles.title', 80),
        },
      ]}
    />
  );
};

/** Chat assist: the follow-up suggestion and input completion rows. */
export const ChatAssistSectionSkeleton = () => {
  const text = useSkeletonText('setting');
  const row = (key: string) => ({
    control: { height: 32, width: 320 },
    desc: text(`systemAgent.${key}.modelDesc`, 240, 12),
    label: text(`systemAgent.${key}.title`, 96, 14),
  });

  return (
    <SettingsFormSkeleton
      groups={[
        {
          desc: text('chatPreference.assist.desc', 360, 12),
          items: [row('followUpAction'), row('inputCompletion')],
          title: text('chatPreference.assist.title', 64),
        },
      ]}
    />
  );
};

/** Input & sending: send key (not on mobile) and paste conversion. */
export const SendingSectionSkeleton = () => {
  const text = useSkeletonText('setting');
  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            ...(isMobileSurface()
              ? []
              : [
                  {
                    control: { height: 32, width: 160 },
                    desc: text('hotkey.sendMessage.desc', 240, 12),
                    label: text('hotkey.sendMessage.title', 72, 14),
                  },
                ]),
            {
              control: SWITCH_CONTROL,
              desc: text('settingChatAppearance.pasteAutoConvert.desc', 360, 12),
              label: text('settingChatAppearance.pasteAutoConvert.title', 120, 14),
              minWidth: undefined,
            },
            {
              control: SWITCH_CONTROL,
              desc: text('settingConversation.voiceMessage.desc', 360, 12),
              label: text('settingConversation.voiceMessage.title', 96, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingConversation.input.title', 72),
        },
      ]}
    />
  );
};

/** Message display: the vertical font-size slider with its preview, link icons, then the usage row. */
export const DisplaySectionSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: [
            {
              control: (
                <Flexbox gap={16} width={'100%'}>
                  <Flexbox gap={24}>
                    <SkeletonBar height={4} />
                    <Flexbox horizontal align={'center'} justify={'space-between'}>
                      <SkeletonBar height={14} width={12} />
                      <SkeletonBar height={14} width={40} />
                      <SkeletonBar height={14} width={12} />
                    </Flexbox>
                  </Flexbox>
                  <Flexbox justify={'center'} style={{ height: 30 }}>
                    <SkeletonBar height={16} width={340} />
                  </Flexbox>
                </Flexbox>
              ),
              desc: text('settingChatAppearance.fontSize.desc', 72, 12),
              label: text('settingChatAppearance.fontSize.title', 56, 14),
              layout: 'vertical',
              minWidth: '100%',
            },
            {
              control: SWITCH_CONTROL,
              // The loaded description is a two-line link preview.
              desc: (
                <Flexbox gap={6} paddingBlock={4}>
                  <SkeletonBar height={14} width={160} />
                  <SkeletonBar height={14} width={200} />
                </Flexbox>
              ),
              label: text('settingChatAppearance.linkIcon.title', 120, 14),
              minWidth: undefined,
            },
            {
              control: SWITCH_CONTROL,
              desc: text('settingChatAppearance.showMessageUsage.desc', 320, 12),
              label: text('settingChatAppearance.showMessageUsage.title', 120, 14),
              minWidth: undefined,
            },
          ],
          title: text('settingConversation.display.title', 72),
        },
      ]}
    />
  );
};

export const ThemesSectionSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsFormSkeleton
      groups={[
        {
          items: ['transitionMode', 'highlighterTheme', 'mermaidTheme'].map((key) => ({
            control: (
              <PreviewRow
                title={text(`settingChatAppearance.${key}.title`, 96)}
                wideControl={key !== 'transitionMode'}
                control={
                  <SkeletonBar height={32} width={key === 'transitionMode' ? 151 : '100%'} />
                }
              >
                <SkeletonBar height={180} />
              </PreviewRow>
            ),
            label: null,
            layout: 'vertical',
          })),
          title: text('settingConversation.themes.title', 96),
        },
      ]}
    />
  );
};

/** The conversation sections, as direct children of the 36px-gap settings container. */
const Body = () => (
  <>
    <ReplySectionSkeleton />
    <SearchAndRetrievalSectionSkeleton />
    <ChatTitlesSectionSkeleton />
    <ChatAssistSectionSkeleton />
    <SendingSectionSkeleton />
    <DisplaySectionSkeleton />
    <ThemesSectionSkeleton />
  </>
);

const ConversationSkeleton: SettingsTabSkeleton = { Body };

export { ConversationSkeleton };
