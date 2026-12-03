import { TASK_TAG } from '@/const/plugin';

import { type MarkdownElement } from '../types';
import { remarkTaskBlock } from './remarkTaskBlock';
import { Render as Component } from './Render';

export { TaskCardScopeProvider } from './context';

const TaskElement: MarkdownElement = {
  Component,
  remarkPlugin: remarkTaskBlock,
  scope: 'user',
  tag: TASK_TAG,
};

export { TaskElement };
