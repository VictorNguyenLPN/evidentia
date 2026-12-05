'use client';

import { memo } from 'react';

import { CreateGenerationPage } from '@/features/Generation/CreateGenerationPage';
import { MusicWorkspace } from '@/features/Generation/Music/MusicWorkspace';
import { PromptInput } from '@/features/Generation/Music/PromptInput';

const DesktopMusicPage = memo(() => (
  <CreateGenerationPage PromptInput={PromptInput} Workspace={MusicWorkspace} path="/music" />
));

DesktopMusicPage.displayName = 'DesktopMusicPage';

export default DesktopMusicPage;
