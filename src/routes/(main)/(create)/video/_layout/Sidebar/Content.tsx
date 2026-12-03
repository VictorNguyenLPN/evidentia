'use client';

import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { Body } from '@/features/Generation/GenerationLayout/Body';
import { Header } from '@/features/Generation/GenerationLayout/Header';
import type { GenerationLayoutCommonProps } from '@/features/Generation/GenerationLayout/types';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';
import { useVideoStore } from '@/store/video';
import { generationTopicSelectors } from '@/store/video/slices/generationTopic/selectors';

const useVideoSidebarProps = (): GenerationLayoutCommonProps => {
  const { t } = useTranslation('common');
  return {
    breadcrumb: [{ href: '/video', title: t('tab.video') }],
    generationTopicsSelector: generationTopicSelectors.generationTopics,
    namespace: 'video',
    navKey: 'video',
    useStore: useVideoStore,
    viewModeStatusKey: 'videoTopicViewMode',
  };
};

const VideoSidebarContent = memo(() => {
  const props = useVideoSidebarProps();
  return <SideBarLayout body={<Body {...props} />} header={<Header {...props} />} />;
});

VideoSidebarContent.displayName = 'VideoSidebarContent';

export default VideoSidebarContent;
