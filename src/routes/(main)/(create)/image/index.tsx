'use client';

import { memo } from 'react';

import { CreateGenerationPage } from '@/features/Generation/CreateGenerationPage';
import { ImageWorkspace } from '@/features/Generation/Image/ImageWorkspace';
import { PromptInput } from '@/features/Generation/Image/PromptInput';
import { useImageReferenceUpload } from '@/features/Generation/Image/PromptInput/useImageReferenceUpload';

const DesktopImagePage = memo(() => {
  const { canDropImage, handleUploadFiles } = useImageReferenceUpload();

  return (
    <CreateGenerationPage
      PromptInput={PromptInput}
      Workspace={ImageWorkspace}
      dragDisabled={!canDropImage}
      path="/image"
      onUploadFiles={handleUploadFiles}
    />
  );
});

DesktopImagePage.displayName = 'DesktopImagePage';

export default DesktopImagePage;
