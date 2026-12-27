import { UserInteractionIdentifier } from '@lobechat/builtin-tool-user-interaction';
import { DEFAULT_INBOX_AVATAR } from '@lobechat/const';

import type { BuiltinAgentDefinition } from '../../types';
import { BUILTIN_AGENT_SLUGS } from '../../types';
import { createSystemRole } from './systemRole';

/**
 * Inbox Agent - the default assistant agent for general conversations
 *
 * Note: model and provider are intentionally undefined to use user's default settings
 */
export const INBOX: BuiltinAgentDefinition = {
  avatar: DEFAULT_INBOX_AVATAR,
  runtime: (ctx) => ({
    plugins: [UserInteractionIdentifier, ...(ctx.plugins || [])],
    systemRole: [
      ctx.storedSystemRole || createSystemRole({ name: ctx.agentName, title: ctx.agentTitle }),
      'Greet the user at most once per chat, only in your first reply when appropriate. Answer later messages directly, even if the user greets you again. A change of topic or a tool call does not start a new chat.',
    ].join('\n\n'),
  }),

  slug: BUILTIN_AGENT_SLUGS.inbox,
};
