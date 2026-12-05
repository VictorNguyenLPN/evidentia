'use client';

import { memo } from 'react';

import { CreateGenerationPage } from '@/features/Generation/CreateGenerationPage';
import { PromptInput } from '@/features/Generation/Video/PromptInput';
import { useVideoReferenceUpload } from '@/features/Generation/Video/PromptInput/useVideoReferenceUpload';
import { VideoWorkspace } from '@/features/Generation/Video/VideoWorkspace';

const DesktopVideoPage = memo(() => {
  const { canDropImage, handleUploadFiles } = useVideoReferenceUpload();

  return (
    <CreateGenerationPage
      PromptInput={PromptInput}
      Workspace={VideoWorkspace}
      dragDisabled={!canDropImage}
      path="/video"
      onUploadFiles={handleUploadFiles}
    />
  );
});

DesktopVideoPage.displayName = 'DesktopVideoPage';

export default DesktopVideoPage;
