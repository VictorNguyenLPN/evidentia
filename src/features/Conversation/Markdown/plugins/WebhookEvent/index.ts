import { WEBHOOK_EVENT_TAG } from '@/const/plugin';

import { type MarkdownElement } from '../types';
import { remarkWebhookEventBlock } from './remarkWebhookEventBlock';
import { Render as Component } from './Render';

const WebhookEventElement: MarkdownElement = {
  Component,
  remarkPlugin: remarkWebhookEventBlock,
  scope: 'user',
  tag: WEBHOOK_EVENT_TAG,
};

export { WebhookEventElement };
