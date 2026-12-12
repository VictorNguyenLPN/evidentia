export const getPrivateDocumentsListBreakpoint = (canEdit: boolean) => (canEdit ? 960 : 760);

export const privateDocumentColumns = {
  title: { key: 'title', titleKey: 'docs.home.columns.title' },
  type: { key: 'identity', titleKey: 'libraries.documentType', width: 86 },
  updated: { key: 'date', titleKey: 'docs.home.columns.updatedAt', width: '15%' },
  chunking: {
    key: 'chunking',
    listSlot: 'extra',
    titleKey: 'libraries.chunkingStatus',
    width: 164,
  },
  embedding: {
    key: 'embedding',
    listSlot: 'extra',
    titleKey: 'libraries.embeddingStatus',
    width: 210,
  },
  actions: {
    key: 'actions',
    listSlot: 'actions',
    titleKey: 'libraries.actions',
    width: 160,
  },
} as const;
