import { SCM_EVENT_TAG } from '@/const/plugin';

import { type MarkdownElement } from '../types';
import { remarkScmEventBlock } from './remarkScmEventBlock';
import { Render as Component } from './Render';

const ScmEventElement: MarkdownElement = {
  Component,
  remarkPlugin: remarkScmEventBlock,
  scope: 'user',
  tag: SCM_EVENT_TAG,
};

export { ScmEventElement };
