import { describe, expect, it } from 'vitest';

import { isLegalPathAllowed, isLegalToolAllowed, isRetiredEvidentiaRpc } from './legalPolicy';

describe('Evidentia surface policy', () => {
  it.each([
    'group.createGroup',
    'personalChatApi.connect',
    'channel.create',
    'agent.createAgent',
    'aiAgent.execSubAgentTask',
    'session.createSession',
  ])('retires %s at the RPC boundary', (path) => {
    expect(isRetiredEvidentiaRpc(path)).toBe(true);
  });
  it.each([
    'aiAgent.execAgent',
    'aiChat.decide',
    'agent.getBuiltinAgent',
    'admin.status',
    'admin.serviceModelRecommendations',
    'admin.setServiceModelRecommendation',
    'topic.updateTopicModel',
    'project.createProject',
  ])('keeps %s at the RPC boundary', (path) => {
    expect(isRetiredEvidentiaRpc(path)).toBe(false);
  });
  it.each([
    '/',
    '/admin',
    '/admin/users',
    '/admin/database',
    '/admin/provider',
    '/admin/provider/openai',
    '/admin/service-model',
    '/agent/a',
    '/agent/a/topic-1',
    '/laws',
    '/laws/law-1',
    '/public',
    '/public/law-1',
    '/public-documents',
    '/public-documents/law-1',
    '/private',
    '/spaces',
    '/resource',
    '/acme/resource',
    '/acme/spaces/pages/docs_1/permission',
    '/eval',
    '/onboarding',
    '/acme/laws/law-1',
    '/acme/public/law-1',
    '/acme/public-documents/law-1',
    '/acme/private',
    '/acme/spaces',
    '/acme/resource/page',
    '/acme/agent/a/topic-1',
    '/acme',
  ])('keeps %s reachable', (path) => {
    expect(isLegalPathAllowed(path)).toBe(true);
  });
  it.each([
    '/settings/provider/openai',
    '/acme/settings/provider',
    '/acme/admin',
    '/acme/admin/users',
    '/admin/accounts',
    '/admin/database/backup',
    '/admin/provider/openai/extra',
    '/admin/service-model/extra',
    '/laws/law-1/extra',
    '/public-documents/law-1/extra',
    '/tasks',
    '/task/t-1',
    '/goals',
    '/agents',
    '/group/g-1',
    '/image',
    '/music',
    '/video',
    '/marketplace/skill/installed',
    '/apps',
    '/memory',
    '/project/p-1',
    '/resource/overview',
    '/resource/public/law-1',
    '/resource/private',
    '/resource/laws',
    '/acme/resource/public',
    '/private/manage',
    '/spaces/manage',
    '/spaces/libraries',
    '/spaces/libraries/lib-1',
    '/acme/spaces/libraries/lib-1/docs/docs_1',
    '/resource/library/lib-1',
    '/resource/sandbox-storage',
    '/resource/works',
    '/settings/devices',
    '/settings/tools',
    '/agent/a/engine',
    '/agent/a/profile',
    '/agent/a/task/t-1',
    '/acme/video',
    '/acme/settings/memory',
    '/acme/agent/a/self-evolving/domain',
  ])('blocks %s including direct links', (path) => {
    expect(isLegalPathAllowed(path)).toBe(false);
  });
  it.each(['searchKnowledgeBase', 'readKnowledge', 'listKnowledgeBases', 'listFiles'])(
    'allows knowledge read %s',
    (api) => {
      expect(isLegalToolAllowed('lobe-knowledge-base', api, 'builtin')).toBe(true);
    },
  );
  it.each([
    ['lobe-knowledge-base', 'createDocument', 'builtin'],
    ['lobe-knowledge-base', 'deleteKnowledgeBase', 'builtin'],
    ['lobe-knowledge-base', 'readKnowledge', 'mcp'],
    ['lobe-local-system', 'runCommand', 'builtin'],
    ['lobe-agent', 'callSubAgent', 'builtin'],
    ['custom-connector', 'readKnowledge', 'mcp'],
  ])('denies %s:%s (%s)', (id, api, type) => {
    expect(isLegalToolAllowed(id, api, type)).toBe(false);
  });
});
