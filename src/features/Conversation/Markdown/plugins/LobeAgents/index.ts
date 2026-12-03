import { type FC } from 'react';

import { AGENTS_TAG } from '@/const/plugin';

import { type MarkdownElement, type MarkdownElementProps } from '../types';
import { rehypeLobeAgents as rehypePlugin } from './rehypePlugin';
import { Render as Component } from './Render';

const LobeAgentsElement: MarkdownElement = {
  Component: Component as unknown as FC<MarkdownElementProps>,
  rehypePlugin,
  scope: 'assistant',
  tag: AGENTS_TAG,
};

export { LobeAgentsElement };
