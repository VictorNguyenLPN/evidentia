'use client';

import { GenerationWorkspace } from '@/features/Generation/GenerationWorkspace';
import { useImageStore } from '@/store/image';
import { generationBatchSelectors, generationTopicSelectors } from '@/store/image/selectors';

import { ImageGenerationFeed as GenerationFeed } from '../GenerationFeed';
import { PromptInput } from '../PromptInput';
import { SkeletonList } from './SkeletonList';

interface ImageWorkspaceProps {
  /** When false, rendered by the page-level fixed bottom input box, not embedded here (consistent with agent layout) */
  embedInput?: boolean;
}

const ImageWorkspace = ({ embedInput = true }: ImageWorkspaceProps) => (
  <GenerationWorkspace
    GenerationFeed={GenerationFeed}
    PromptInput={PromptInput}
    SkeletonList={SkeletonList}
    embedInput={embedInput}
    useStore={useImageStore}
    selectors={{
      activeGenerationTopicId: generationTopicSelectors.activeGenerationTopicId,
      currentGenerationBatches: generationBatchSelectors.currentGenerationBatches,
      generationTopics: generationTopicSelectors.generationTopics,
      isCurrentGenerationTopicLoaded: generationBatchSelectors.isCurrentGenerationTopicLoaded,
    }}
  />
);

export { ImageWorkspace };
