/** First-stage Evidentia surface policy; data and shared runtime services stay intact. */
export const LEGAL_DEMO_SETTINGS = new Set([
  'about',
  'appearance',
  'conversation',
  'hotkey',
  'profile',
  'provider',
  'security',
  'service-model',
  'storage',
  'trash',
]);

const RETIRED_ROOTS = new Set([
  'acceptance',
  'agents',
  'apps',
  'channels',
  'community',
  'dashboard',
  'goal',
  'goals',
  'group',
  'image',
  'marketplace',
  'memory',
  'music',
  'project',
  'projects',
  'task',
  'tasks',
  'verify-im',
  'video',
]);
const AGENT_SETTINGS = new Set([
  'automations',
  'channel',
  'docs',
  'engine',
  'environment',
  'goals',
  'graph',
  'instruction',
  'knowledge',
  'mail',
  'opening',
  'permission',
  'profile',
  'self-evolving',
  'self-learning',
  'share',
  'skills',
  'statistics',
  'stats',
  'tasks',
  'topics',
  'tools',
  'visitor',
  'webhook',
]);

/** Strip only a workspace slug; retired root paths must never become workspace home. */
export const isLegalDemoPathAllowed = (pathname: string): boolean => {
  const parts = pathname.split('/').filter(Boolean);
  if (!parts.length) return true;
  if (RETIRED_ROOTS.has(parts[0])) return false;
  const roots = new Set(['agent', 'eval', 'onboarding', 'page', 'resource', 'settings']);
  if (!roots.has(parts[0])) parts.shift();
  if (!parts.length) return true;
  const [root, ...rest] = parts;
  if (root === 'agent') return rest.length >= 1 && rest.length <= 2 && !AGENT_SETTINGS.has(rest[1]);
  if (root === 'settings') return !rest.length || LEGAL_DEMO_SETTINGS.has(rest[0]);
  if (root === 'resource') return !['sandbox-storage', 'works'].includes(rest[0]);
  return ['eval', 'onboarding', 'page'].includes(root);
};

export const LEGAL_DEMO_KNOWLEDGE_APIS = new Set([
  'listFiles',
  'getFileDetail',
  'listKnowledgeBases',
  'viewKnowledgeBase',
  'searchKnowledgeBase',
  'readKnowledge',
]);

/** Unknown tools, external connectors and knowledge mutations are excluded by default. */
export const isLegalDemoToolAllowed = (identifier: string, apiName: string, type?: string) =>
  (!type || type === 'builtin' || type === 'default') &&
  identifier === 'lobe-knowledge-base' &&
  LEGAL_DEMO_KNOWLEDGE_APIS.has(apiName);
