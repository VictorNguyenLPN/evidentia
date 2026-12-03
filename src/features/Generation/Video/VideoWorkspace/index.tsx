'use client';

import { GenerationWorkspace } from '@/features/Generation/GenerationWorkspace';
import { useVideoStore } from '@/store/video';
import { generationBatchSelectors, videoGenerationTopicSelectors } from '@/store/video/selectors';

import { VideoGenerationFeed as GenerationFeed } from '../GenerationFeed';
import { PromptInput } from '../PromptInput';
import { SkeletonList } from './SkeletonList';

interface VideoWorkspaceProps {
  embedInput?: boolean;
}

const VideoWorkspace = ({ embedInput = true }: VideoWorkspaceProps) => (
  <GenerationWorkspace
    GenerationFeed={GenerationFeed}
    PromptInput={PromptInput}
    SkeletonList={SkeletonList}
    embedInput={embedInput}
    useStore={useVideoStore}
    selectors={{
      activeGenerationTopicId: videoGenerationTopicSelectors.activeGenerationTopicId,
      currentGenerationBatches: generationBatchSelectors.currentGenerationBatches,
      generationTopics: videoGenerationTopicSelectors.generationTopics,
      isCurrentGenerationTopicLoaded: generationBatchSelectors.isCurrentGenerationTopicLoaded,
    }}
  />
);

export { VideoWorkspace };
