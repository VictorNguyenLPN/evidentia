import { MENTION_TAG } from '@/const/plugin';

import { createRemarkSelfClosingTagPlugin } from '../remarkPlugins/createRemarkSelfClosingTagPlugin';
import { type MarkdownElement } from '../types';
import { Render as Component } from './Render';

const Mention: MarkdownElement = {
  Component,
  remarkPlugin: createRemarkSelfClosingTagPlugin(MENTION_TAG),
  scope: 'user',
  tag: MENTION_TAG,
};

export { Mention };
