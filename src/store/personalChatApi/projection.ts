import { defineReplica, identityOnlyScope } from '@/libs/replica';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';

export const personalChatApiResource = defineReplica<string, PersonalChatApiSettings>({
  key: (userId) => userId,
  name: 'personalChatApi',
  scope: identityOnlyScope,
  storage: 'memory',
  version: 1,
});
