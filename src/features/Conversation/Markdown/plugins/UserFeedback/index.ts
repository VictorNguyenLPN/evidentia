import { USER_FEEDBACK_TAG } from '@/const/plugin';

import { type MarkdownElement } from '../types';
import { remarkUserFeedbackBlock } from './remarkUserFeedbackBlock';
import { Render as Component } from './Render';

const UserFeedbackElement: MarkdownElement = {
  Component,
  remarkPlugin: remarkUserFeedbackBlock,
  scope: 'user',
  tag: USER_FEEDBACK_TAG,
};

export { UserFeedbackElement };
