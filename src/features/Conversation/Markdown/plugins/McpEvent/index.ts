import { MCP_EVENT_TAG } from '@/const/plugin';

import { type MarkdownElement } from '../types';
import { remarkMcpEventBlock } from './remarkMcpEventBlock';
import { Render as Component } from './Render';

const McpEventElement: MarkdownElement = {
  Component,
  remarkPlugin: remarkMcpEventBlock,
  scope: 'user',
  tag: MCP_EVENT_TAG,
};

export { McpEventElement };
