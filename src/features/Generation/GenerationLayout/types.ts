'use client';

export interface GenerationLayoutCommonProps {
  generationTopicsSelector: (s: any) => any;
  namespace: 'image' | 'music' | 'video';
  navKey: string;
  useStore: (selector: (s: any) => any) => any;
  viewModeStatusKey: 'imageTopicViewMode' | 'musicTopicViewMode' | 'videoTopicViewMode';
}
