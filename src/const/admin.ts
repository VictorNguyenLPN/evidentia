export const ADMIN_PAGE_SIZE = 20;
export const ADMIN_SEARCH_MAX_LENGTH = 200;
export const ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER = 'custom';

export const ADMIN_DATABASE_TABLES = [
  'users',
  'workspaces',
  'files',
  'documents',
  'chunks',
  'embeddings',
  'legal_documents',
  'legal_document_chunks',
  'legal_document_embeddings',
  'user_memories',
  'user_memories_edges',
  'goal_nodes',
  'goal_edges',
] as const;

export const ADMIN_DATABASE_GRAPHS = ['memory', 'goals'] as const;
