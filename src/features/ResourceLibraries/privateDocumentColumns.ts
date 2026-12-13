export const getPrivateDocumentsListBreakpoint = (canManageDocuments: boolean) =>
  canManageDocuments ? 900 : 760;

export const privateDocumentColumns = {
  title: { key: 'title', titleKey: 'docs.home.columns.title' },
  type: { key: 'identity', titleKey: 'libraries.documentType', width: 72 },
  owner: { key: 'owner', listSlot: 'extra', titleKey: 'docs.home.columns.owner', width: '14%' },
  permission: {
    key: 'permission',
    listSlot: 'extra',
    titleKey: 'libraries.permission',
    width: 100,
  },
  updated: { key: 'date', titleKey: 'docs.home.columns.updatedAt', width: '12%' },
  chunking: {
    key: 'chunking',
    listSlot: 'extra',
    titleKey: 'libraries.chunkingStatus',
    width: 152,
  },
  embedding: {
    key: 'embedding',
    listSlot: 'extra',
    titleKey: 'libraries.embeddingStatus',
    width: 144,
  },
  actions: {
    key: 'actions',
    listSlot: 'actions',
    titleKey: 'libraries.actions',
    width: 56,
  },
} as const;

export const privateDocumentActionColumn = (canManageDocuments: boolean) => ({
  ...privateDocumentColumns.actions,
  width: canManageDocuments ? 110 : privateDocumentColumns.actions.width,
});
