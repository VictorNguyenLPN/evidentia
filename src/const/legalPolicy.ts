/** Evidentia product surface policy; data and shared runtime services stay intact. */
export const LEGAL_SETTINGS = new Set([
  'about',
  'appearance',
  'conversation',
  'hotkey',
  'profile',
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
export const isLegalPathAllowed = (pathname: string): boolean => {
  const parts = pathname.split('/').filter(Boolean);
  if (!parts.length) return true;
  if (parts[0] === 'admin') {
    if (parts[1] === 'provider') return parts.length <= 3;
    return (
      parts.length === 1 ||
      (parts.length === 2 && ['users', 'database', 'service-model'].includes(parts[1]))
    );
  }
  if (RETIRED_ROOTS.has(parts[0])) return false;
  const roots = new Set([
    'agent',
    'eval',
    'laws',
    'onboarding',
    'page',
    'private',
    'public',
    'public-documents',
    'resource',
    'settings',
    'spaces',
  ]);
  if (!roots.has(parts[0])) parts.shift();
  if (!parts.length) return true;
  const [root, ...rest] = parts;
  if (root === 'agent') return rest.length >= 1 && rest.length <= 2 && !AGENT_SETTINGS.has(rest[1]);
  if (root === 'settings') return !rest.length || LEGAL_SETTINGS.has(rest[0]);
  if (['laws', 'public', 'public-documents'].includes(root)) return rest.length <= 1;
  if (root === 'private') return !rest.length;
  if (root === 'spaces') {
    if (!rest.length) return true;
    if (rest[0] === 'pages')
      return rest.length === 2 || (rest.length === 3 && rest[2] === 'permission');
    return rest[0] === 'files' && rest.length === 2;
  }
  if (root === 'resource')
    return ![
      'laws',
      'library',
      'overview',
      'private',
      'public',
      'sandbox-storage',
      'works',
    ].includes(rest[0]);
  return ['eval', 'onboarding', 'page'].includes(root);
};

export const LEGAL_KNOWLEDGE_APIS = new Set([
  'listFiles',
  'getFileDetail',
  'listKnowledgeBases',
  'viewKnowledgeBase',
  'searchKnowledgeBase',
  'readKnowledge',
]);

/** Allow only the read APIs exposed by the Evidentia chat. */
export const isLegalToolAllowed = (identifier: string, apiName: string, type?: string) =>
  (!type || type === 'builtin' || type === 'default') &&
  ((identifier === 'lobe-knowledge-base' && LEGAL_KNOWLEDGE_APIS.has(apiName)) ||
    (identifier === 'lobe-web-browsing' && apiName === 'search'));

const retiredRpcNamespaces = new Set([
  'acceptance',
  'acceptanceComment',
  'agentAccount',
  'agentBotProvider',
  'agentBotWake',
  'agentSignal',
  'channel',
  'goal',
  'group',
  'personalChatApi',
  'task',
  'verify',
]);

const retiredRpcProcedures = new Set([
  'agent.createAgent',
  'agent.createAgentOnly',
  'agent.duplicateAgent',
  'aiAgent.execAgents',
  'aiAgent.execGroupAgent',
  'aiAgent.execSubAgentTask',
  'aiAgent.createClientGroupAgentTaskThread',
  'aiAgent.createClientTaskThread',
  'aiAgent.beginServerDefaultHeterogeneousOperation',
  'aiAgent.scheduleAgentRun',
  'session.createSession',
]);

export const isRetiredEvidentiaRpc = (path: string) =>
  retiredRpcNamespaces.has(path.split('.', 1)[0]) || retiredRpcProcedures.has(path);
