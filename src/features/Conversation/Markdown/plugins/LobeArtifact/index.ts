import { type FC } from 'react';

import { ARTIFACT_TAG } from '@/const/plugin';

import { type MarkdownElement, type MarkdownElementProps } from '../types';
import { rehypeAntArtifact as rehypePlugin } from './rehypePlugin';
import { Render as Component } from './Render';

const AntArtifactElement: MarkdownElement = {
  Component: Component as unknown as FC<MarkdownElementProps>,
  rehypePlugin,
  scope: 'assistant',
  tag: ARTIFACT_TAG,
};

export { AntArtifactElement };
