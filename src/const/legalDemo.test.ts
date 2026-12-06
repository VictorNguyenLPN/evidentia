import { describe, expect, it } from 'vitest';

import { isLegalDemoPathAllowed, isLegalDemoToolAllowed } from './legalDemo';

describe('Evidentia surface policy', () => {
  it.each([
    '/',
    '/agent/a',
    '/agent/a/topic-1',
    '/resource',
    '/resource/library/lib-1',
    '/settings/provider/openai',
    '/eval',
    '/onboarding',
    '/acme/resource',
    '/acme/agent/a/topic-1',
    '/acme/settings/provider',
    '/acme',
  ])('keeps %s reachable', (path) => {
    expect(isLegalDemoPathAllowed(path)).toBe(true);
  });
  it.each([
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
    expect(isLegalDemoPathAllowed(path)).toBe(false);
  });
  it.each(['searchKnowledgeBase', 'readKnowledge', 'listKnowledgeBases', 'listFiles'])(
    'allows knowledge read %s',
    (api) => {
      expect(isLegalDemoToolAllowed('lobe-knowledge-base', api, 'builtin')).toBe(true);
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
    expect(isLegalDemoToolAllowed(id, api, type)).toBe(false);
  });
});
