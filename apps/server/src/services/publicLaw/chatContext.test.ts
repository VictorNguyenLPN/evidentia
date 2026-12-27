import { PublicLawSearchSchema } from '@lobechat/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { addPublicLawChatContext, resolvePublicLawChatContext } from './chatContext';

const mocks = vi.hoisted(() => ({
  decide: vi.fn(),
  findAmendments: vi.fn(),
  findDocument: vi.fn(),
  findSettings: vi.fn(),
  getFileContents: vi.fn(),
  readWebSearchReceipt: vi.fn(),
  retrieve: vi.fn(),
}));

vi.mock('@/database/models/agent', () => ({
  AgentModel: class {
    resolveIdBySlug = async () => 'inbox-agent';
  },
}));
vi.mock('@/database/models/legalDocument', () => ({
  LegalDocumentModel: class {
    findByReference = mocks.findDocument;
  },
}));
vi.mock('@/database/models/legalDocumentAmendments', () => ({
  findLegalDocumentAmendments: mocks.findAmendments,
}));
vi.mock('@/server/services/systemAgent/serviceModels', () => ({
  resolveConfiguredServiceModel: async () => ({
    model: 'decision-model',
    provider: 'decision-provider',
  }),
}));
vi.mock('@/server/modules/ModelRuntime', () => ({
  initModelRuntimeFromDB: async () => ({ decide: mocks.decide }),
}));
vi.mock('@/server/services/knowledgeBase', () => ({
  KnowledgeBaseSearchService: class {
    getFileContents = mocks.getFileContents;
  },
}));
vi.mock('./search', () => ({ retrievePublicLaw: mocks.retrieve }));
vi.mock('./webSearchConsent', () => ({
  readWebSearchReceipt: mocks.readWebSearchReceipt,
  topicWebSearchScope: (topicId: string) => `topic:${topicId}`,
}));

const input = {
  agentId: 'inbox-agent',
  db: { query: { userSettings: { findFirst: mocks.findSettings } } } as unknown as LobeChatDatabase,
  messages: [{ content: 'Điều 123 quy định gì?', role: 'user' }],
  userId: 'reader',
};

const decision = (searchProbability: number, followUpProbability = 0) => ({
  answers: {
    needsPreviousQuestion: { probability: followUpProbability, type: 'boolean' },
    needsPublicLaw: { probability: searchProbability, type: 'boolean' },
  },
});

describe('public document chat context', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findAmendments.mockResolvedValue([]);
  });

  const selection = {
    content: 'Thời hạn thanh toán là 30 ngày.',
    id: 'spaces:contract',
    source: 'text',
    title: 'Hợp đồng',
  };
  const attached = {
    ...input,
    messages: [{ ...input.messages[0], metadata: { contextSelections: [selection] } }],
    webSearchAvailable: true,
  };
  const assess = (sufficient: number, library: number, web: number) => ({
    answers: {
      ...decision(library).answers,
      attachmentSufficient: { probability: sufficient, type: 'boolean' },
      needsWebSearch: { probability: web, type: 'boolean' },
    },
  });

  it('reads the current file, chunks it and cites each passage without external lookup', async () => {
    const content = 'Hạn trả tiền là 30 ngày.\n'.repeat(60);
    mocks.getFileContents.mockResolvedValue([
      { content, fileId: 'file-1', filename: 'Hợp đồng.txt' },
    ]);
    mocks.decide.mockResolvedValue(assess(1, 1, 1));
    const result = await resolvePublicLawChatContext({
      ...attached,
      messages: [
        { ...attached.messages[0], fileList: [{ id: 'old' }] },
        { ...input.messages[0], fileList: [{ id: 'file-1' }, { id: 'file-1' }] },
      ],
    });
    expect(mocks.getFileContents).toHaveBeenCalledWith(['file-1']);
    const refs = result?.search.references ?? [];
    expect(refs.length).toBeGreaterThan(1);
    expect(refs[0]).toMatchObject({ attachment: { index: 1, startLine: 1 }, number: 1 });
    expect(refs[1].attachment?.index).toBe(2);
    expect(result?.context).toContain('[2](#attachment-2)');
    expect(mocks.decide.mock.calls[0][0].state.attachments[0].excerpt).toBe(refs[0].excerpts[0]);
    expect(result?.search).toMatchObject({
      attachmentAssessment: 'sufficient',
      status: 'skipped',
      webDecision: { selected: false },
    });
    expect(mocks.findDocument).not.toHaveBeenCalled();
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it('keeps distinct attachment and legal citations when checking a contract against the library', async () => {
    mocks.decide.mockResolvedValue(assess(0, 1, 0));
    mocks.retrieve.mockResolvedValue([
      {
        documentId: 'law',
        excerpt: 'Quy định bổ sung',
        identity: '1/2025',
        score: 1,
        title: 'Luật',
      },
    ]);
    const result = await resolvePublicLawChatContext(attached);
    expect(result?.search).toMatchObject({
      attachmentAssessment: 'insufficient',
      references: [
        { documentId: selection.id, excerpts: [selection.content], number: 1 },
        { documentId: 'law', number: 2 },
      ],
      status: 'found',
      webDecision: { selected: false },
    });
    expect(result?.context).toContain('[1](#attachment-1)');
    expect(result?.context).toContain('[2](/public-documents/law)');
    expect(PublicLawSearchSchema.parse(result?.search)).toEqual(result?.search);
  });

  it('allows web verification alone when the missing information is outside the library', async () => {
    mocks.decide.mockResolvedValue(assess(0, 0, 1));
    const result = await resolvePublicLawChatContext(attached);
    expect(result?.search).toMatchObject({
      attachmentAssessment: 'insufficient',
      references: [{ number: 1 }],
      status: 'skipped',
      webDecision: { selected: true },
    });
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it('does not claim completeness for a truncated attachment or a failed assessment', async () => {
    mocks.decide.mockResolvedValueOnce(assess(1, 0, 0)).mockRejectedValueOnce(new Error('offline'));
    const truncated = { ...selection, truncated: true };
    const result = await resolvePublicLawChatContext({
      ...attached,
      messages: [{ ...input.messages[0], metadata: { contextSelections: [truncated] } }],
    });
    expect(result?.search.attachmentAssessment).toBe('insufficient');
    expect(result?.context).toContain('missing or truncated');
    expect((await resolvePublicLawChatContext(attached))?.search).toMatchObject({
      attachmentAssessment: 'unknown',
      references: [{ number: 1 }],
      status: 'unavailable',
      webDecision: { selected: false },
    });
  });

  it('uses the approved web excerpts as input and retains activity even when legal lookup is skipped', async () => {
    const content = 'What is the latest official Python release?';
    const evidence = {
      excerpt: 'Official downloads',
      title: 'Python',
      url: 'https://www.python.org/downloads/',
    };
    const activity = {
      choice: 'once',
      query: content,
      sources: [{ title: evidence.title, url: evidence.url }],
      status: 'found',
    };
    mocks.readWebSearchReceipt.mockResolvedValue({ activity, evidence: [evidence] });
    mocks.decide.mockResolvedValue(decision(0));
    const result = await resolvePublicLawChatContext({
      ...input,
      messages: [{ content, metadata: { webSearchReceipt: 'receipt' }, role: 'user' }],
      topicId: 'current-topic',
    });
    expect(mocks.readWebSearchReceipt).toHaveBeenCalledWith(
      { userId: input.userId },
      'topic:current-topic',
      'receipt',
      content,
    );
    expect(result?.context).toContain(evidence.excerpt);
    expect(result?.context).toContain(evidence.url);
    expect(result?.search).toEqual({
      processingSteps: [{ kind: 'decision', status: 'found' }],
      status: 'skipped',
      webActivity: activity,
    });
    expect(mocks.decide).toHaveBeenCalledWith(
      expect.objectContaining({ state: { conversation: [{ content, role: 'user' }] } }),
      expect.anything(),
    );
  });

  it.each([
    'tìm cho tôi nội dung của điều 123 bộ luật hình sự 2015',
    'Tìm cho tôi nguyên văn Điều 123 của Bộ luật Hình sự năm 2015.',
  ])('supplies the exact article as evidence for the model for %s', async (content) => {
    const article = 'Điều 123. Tội giết người';
    const chapter = 'Chương XIV';
    const title = 'Bộ luật Hình sự số 100/2015/QH13';
    mocks.findDocument.mockResolvedValue({
      body: {
        sections: [
          {
            children: [
              {
                children: [
                  { children: [], heading: 'Khoản 1', paragraphs: ['Văn bản khoản một.'] },
                  { children: [], heading: 'Khoản 2', paragraphs: ['Văn bản khoản hai.'] },
                ],
                heading: article,
                paragraphs: [],
              },
              { children: [], heading: 'Điều 123a', paragraphs: ['Điều khác.'] },
            ],
            heading: chapter,
            paragraphs: [],
          },
        ],
      },
      id: 'law-1',
      identity: '100/2015/QH13',
      title,
      updatedAt: new Date('2025-01-01'),
    });

    const result = await resolvePublicLawChatContext({
      ...input,
      messages: [{ content, role: 'user' }],
    });
    expect(result).toMatchObject({
      search: {
        processingSteps: [
          { documents: [{ documentId: 'law-1', title }], kind: 'exact', status: 'found' },
          { kind: 'graph', status: 'empty' },
          { kind: 'selected', status: 'found' },
        ],
        references: [{ articlePath: [chapter, article], documentId: 'law-1', number: 1 }],
        status: 'found',
      },
    });
    const evidence = JSON.parse(result?.context?.split('\n').at(-1) ?? 'null');
    expect(evidence).toMatchObject([
      {
        citation: '[1](/public-documents/law-1)',
        excerpt: `## ${article}\n\n### Khoản 1\n\nVăn bản khoản một.\n\n### Khoản 2\n\nVăn bản khoản hai.`,
      },
    ]);
    expect(result).not.toHaveProperty('answer');
    expect(mocks.findDocument).toHaveBeenCalledWith({
      title: expect.stringMatching(/bộ luật hình sự/i),
      year: '2015',
    });
    expect(mocks.decide).not.toHaveBeenCalled();
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expect(mocks.findAmendments).toHaveBeenCalledWith(input.db, [
      { articlePath: [chapter, article], documentId: 'law-1' },
    ]);
  });

  it.each(['Phân tích Điều 123 Bộ luật Hình sự 2015', 'Điều 123 Bộ luật Hình sự 2015'])(
    'still uses grounded generation for a turn without a lookup request: %s',
    async (content) => {
      mocks.decide.mockResolvedValue(decision(0.95));
      mocks.retrieve.mockResolvedValue([]);

      await resolvePublicLawChatContext({ ...input, messages: [{ content, role: 'user' }] });

      expect(mocks.findDocument).not.toHaveBeenCalled();
      expect(mocks.retrieve).toHaveBeenCalledWith(
        input.db,
        'reader',
        content,
        expect.any(AbortSignal),
        {
          mode: 'hybrid',
          reportStep: expect.any(Function),
          topK: 5,
        },
      );
    },
  );

  it('continues to search when the article lookup cannot identify a document', async () => {
    const content = 'Tìm nội dung Điều 123 Bộ luật Hình sự 2015';
    mocks.findDocument.mockResolvedValue(undefined);
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockResolvedValue([]);

    await expect(
      resolvePublicLawChatContext({ ...input, messages: [{ content, role: 'user' }] }),
    ).resolves.toMatchObject({ search: { status: 'empty' } });
    expect(mocks.findDocument).toHaveBeenCalledOnce();
    expect(mocks.retrieve).toHaveBeenCalledOnce();
  });

  it('leaves ordinary turns alone when the Decision model skips the public library', async () => {
    mocks.decide.mockResolvedValue({
      ...decision(0.05),
      providerMetadata: { lobehub: { decisionMode: 'native' } },
    });
    await expect(
      resolvePublicLawChatContext({
        ...input,
        messages: [{ content: 'Chào bạn', role: 'user' }],
      }),
    ).resolves.toEqual({
      search: { processingSteps: [{ kind: 'decision', status: 'found' }], status: 'skipped' },
    });

    expect(mocks.decide).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'decision-model' }),
      expect.anything(),
    );
    expect(mocks.decide.mock.calls[0][0].questions).not.toHaveProperty('needsWebSearch');
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it('asks for web verification of a public profile while skipping the legal library', async () => {
    mocks.decide.mockResolvedValue({
      answers: {
        ...decision(0.05).answers,
        needsWebSearch: { probability: 0.95, type: 'boolean' },
      },
      providerMetadata: {
        lobehub: {
          decisionMode: 'emulated',
          evidence: { needsWebSearch: 'Verify the person and their university affiliation.' },
        },
      },
    });

    const result = await resolvePublicLawChatContext({
      ...input,
      messages: [{ content: 'PGS. TS. Lê Anh Cường TDTU là ai?', role: 'user' }],
      webSearchAvailable: true,
    });

    expect(mocks.decide.mock.calls[0][0].questions).toHaveProperty('needsWebSearch');
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expect(result?.context).toContain('Use the available web search before answering');
    expect(result?.search).toEqual({
      processingSteps: [{ kind: 'decision', status: 'found' }],
      status: 'skipped',
      webDecision: {
        explanation: 'Verify the person and their university affiliation.',
        selected: true,
      },
    });
  });

  it.each([0.1, 0.9])(
    'retains the legal evidence when the web probability is %s',
    async (probability) => {
      mocks.decide.mockResolvedValue({
        answers: {
          ...decision(0.95).answers,
          needsWebSearch: { probability, type: 'boolean' },
        },
      });
      mocks.retrieve.mockResolvedValue([
        {
          documentId: 'law-1',
          excerpt: 'Điều 123',
          identity: '123/2025',
          score: 0.8,
          title: 'Bộ luật',
        },
      ]);

      const result = await resolvePublicLawChatContext({ ...input, webSearchAvailable: true });

      expect(result?.context).toContain('[1](/public-documents/law-1)');
      expect(result?.context).toContain(
        probability < 0.5 ? 'without calling web search' : 'Use the available web search',
      );
      expect(result?.search).toMatchObject({
        status: 'found',
        webDecision: { selected: probability >= 0.5 },
      });
    },
  );

  it('retains a valid web decision if the legal decision is unavailable', async () => {
    mocks.decide.mockResolvedValue({
      answers: {
        needsPublicLaw: { type: 'refusal' },
        needsWebSearch: { probability: 0.95, type: 'boolean' },
      },
    });

    await expect(
      resolvePublicLawChatContext({ ...input, webSearchAvailable: true }),
    ).resolves.toMatchObject({
      context: expect.stringContaining('Use the available web search'),
      search: { status: 'unavailable', webDecision: { selected: true } },
    });
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it('adds evidence guidance when Decision fails before retrieval', async () => {
    mocks.decide.mockRejectedValue(new Error('Decision unavailable'));
    await expect(resolvePublicLawChatContext(input)).resolves.toMatchObject({
      context: expect.stringContaining('the public library could not verify the answer'),
      search: { processingSteps: [{ kind: 'decision', status: 'failed' }], status: 'unavailable' },
    });
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it.each([
    { probability: 0.05, status: 'skipped' },
    { probability: 0.95, status: 'empty' },
  ])(
    'preserves the LLM decision explanation when the result is $status',
    async ({ probability, status }) => {
      mocks.decide.mockResolvedValue({
        ...decision(probability),
        providerMetadata: {
          lobehub: {
            decisionMode: 'emulated',
            evidence: { needsPublicLaw: '  The request asks about\n a specific provision.  ' },
          },
        },
      });
      mocks.retrieve.mockResolvedValue([]);

      await expect(resolvePublicLawChatContext(input)).resolves.toMatchObject({
        search: { decisionExplanation: 'The request asks about a specific provision.', status },
      });
    },
  );

  it('retrieves public excerpts when selected by the model and supplies their document links', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockResolvedValue([
      {
        documentId: 'vb 123',
        excerpt: 'Đoạn văn bản nguồn',
        identity: '123/2025',
        score: 0.72,
        title: 'Văn bản nguồn',
      },
      { documentId: 'unrelated', excerpt: 'Không liên quan', score: Number.NaN },
    ]);

    const result = await resolvePublicLawChatContext(input);
    const context = result?.context;

    expect(mocks.retrieve).toHaveBeenCalledExactlyOnceWith(
      input.db,
      'reader',
      'Điều 123 quy định gì?',
      expect.any(AbortSignal),
      { mode: 'hybrid', reportStep: expect.any(Function), topK: 5 },
    );
    expect(context).toContain('[1](/public-documents/vb%20123)');
    expect(context).toContain('Đoạn văn bản nguồn');
    expect(context).toContain('You may reuse exact wording from the sources');
    expect(context).not.toContain('Không liên quan');
    expect(result?.search).toEqual({
      amendmentLookup: { changes: [], status: 'unverified' },
      processingSteps: [
        { kind: 'decision', status: 'found' },
        { kind: 'selected', status: 'found' },
      ],
      references: [
        {
          documentId: 'vb 123',
          excerpts: ['Đoạn văn bản nguồn'],
          identity: '123/2025',
          number: 1,
          title: 'Văn bản nguồn',
        },
      ],
      sources: [
        {
          documentId: 'vb 123',
          identity: '123/2025',
          title: 'Văn bản nguồn',
        },
      ],
      status: 'found',
    });
    const dialogue = [{ content: 'Existing persona', role: 'system' as const }];
    expect(addPublicLawChatContext(dialogue, context!)[0].content).toContain('Existing persona');
    expect(dialogue[0].content).toBe('Existing persona');
  });

  it.each(['dense', 'keyword', 'hybrid'])(
    'adds citable one-hop amendments after %s retrieval',
    async (mode) => {
      mocks.decide.mockResolvedValue(decision(0.95));
      mocks.findSettings.mockResolvedValue({ general: { publicLawSearchMode: mode } });
      const candidate = {
        chunkId: 'affected-clause',
        documentId: 'law-1',
        excerpt: 'Nội dung cũ.',
        identity: '1/2025/QH15',
        score: 0.8,
        title: 'Luật gốc',
      };
      const kind = mode === 'keyword' ? 'bm25' : mode;
      mocks.retrieve.mockImplementation(async (_db, _user, _query, _signal, { reportStep }) => {
        reportStep({
          documents: [{ documentId: 'law-1', title: 'Luật gốc' }],
          kind,
          status: 'found',
        });
        return [candidate];
      });
      mocks.findAmendments.mockResolvedValue([
        {
          chunkId: 'amending-clause',
          documentId: 'law-2',
          documentUpdatedAt: new Date('2025-06-15'),
          effectiveFrom: '2025-07-01',
          excerpt: 'Sửa đổi khoản 2 Điều 3.',
          hierarchyPath: ['Luật sửa đổi', 'Điều 1', 'Khoản 1'],
          identity: '2/2025/QH15',
          relationLabel: 'Sửa đổi',
          sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/2',
          targetDocumentId: 'law-1',
          targetIdentity: '1/2025/QH15',
          targetProvisionTitle: 'Khoản 2, Điều 3',
          title: 'Luật sửa đổi',
        },
      ]);

      const result = await resolvePublicLawChatContext(input);

      expect(mocks.retrieve).toHaveBeenCalledWith(
        input.db,
        input.userId,
        expect.any(String),
        expect.any(AbortSignal),
        { mode, reportStep: expect.any(Function), topK: 5 },
      );
      expect(mocks.findAmendments).toHaveBeenCalledExactlyOnceWith(input.db, [
        { chunkId: 'affected-clause', documentId: 'law-1' },
      ]);
      const parsed = PublicLawSearchSchema.parse(result?.search);
      expect(parsed.processingCandidates).toBeUndefined();
      expect(parsed.processingSteps).toEqual([
        { kind: 'decision', status: 'found' },
        { documents: [{ documentId: 'law-1', title: 'Luật gốc' }], kind, status: 'found' },
        { kind: 'graph', status: 'found' },
        { kind: 'selected', status: 'found' },
      ]);
      expect(result?.search.amendmentLookup).toMatchObject({
        changes: [
          {
            affectedIdentity: '1/2025/QH15',
            affectedProvision: 'Khoản 2, Điều 3',
            amendingDocument: {
              documentId: 'law-2',
              sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/2',
            },
            effectiveFrom: '2025-07-01',
            referenceNumber: 2,
          },
        ],
        status: 'found',
      });
      expect(result?.search.references).toMatchObject([
        { chunkId: 'affected-clause', number: 1 },
        { articlePath: ['Điều 1'], chunkId: 'amending-clause', number: 2 },
      ]);
      expect(parsed.amendmentLookup).toEqual(result?.search.amendmentLookup);
      expect(result?.context).toContain('[2](/public-documents/law-2)');
      expect(result?.context).toContain('Sửa đổi khoản 2 Điều 3.');
    },
  );

  it('keeps retrieved sources if the amendment lookup fails', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockResolvedValue([
      {
        chunkId: 'clause',
        documentId: 'law',
        excerpt: 'Nội dung gốc.',
        identity: '1/2025',
        score: 1,
        title: 'Luật gốc',
      },
    ]);
    mocks.findAmendments.mockRejectedValue(new Error('Graph offline'));

    await expect(resolvePublicLawChatContext(input)).resolves.toMatchObject({
      search: {
        amendmentLookup: { changes: [], status: 'unavailable' },
        references: [{ chunkId: 'clause', number: 1 }],
        status: 'found',
      },
    });
  });

  it('uses the saved cosine preference and Top K and keeps finite excerpts with low scores', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.findSettings.mockResolvedValue({
      general: { enablePureCosinePublicLawRetrieval: true, publicLawTopK: 12 },
    });
    mocks.retrieve.mockResolvedValue([
      {
        chunkId: 'low-score',
        documentId: 'law',
        excerpt: 'A chunk selected by its cosine rank',
        identity: '123/2025',
        score: 0.12,
        title: 'Example law',
      },
    ]);

    const result = await resolvePublicLawChatContext(input);

    expect(mocks.findSettings).toHaveBeenCalledExactlyOnceWith({
      columns: { general: true },
      where: expect.anything(),
    });
    expect(mocks.retrieve).toHaveBeenCalledExactlyOnceWith(
      input.db,
      input.userId,
      'Điều 123 quy định gì?',
      expect.any(AbortSignal),
      { mode: 'dense', reportStep: expect.any(Function), topK: 12 },
    );
    expect(result?.search.references).toMatchObject([{ chunkId: 'low-score', number: 1 }]);
  });

  it('uses separate reference numbers for retrieved points under the same article', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    const articles = [
      { excerpt: 'Trích đoạn điểm a', path: ['Điều 2. Cơ sở', 'Khoản 1', 'Điểm a'] },
      { excerpt: 'Trích đoạn Điều 3', path: ['Điều 3. Nguyên tắc'] },
      { excerpt: 'Trích đoạn điểm c', path: ['Điều 2. Cơ sở', 'Khoản 1', 'Điểm c'] },
      { excerpt: 'Trích đoạn Điều 5', path: ['Điều 5. Hiệu lực'] },
    ];
    mocks.retrieve.mockResolvedValue(
      [...articles, articles[0]].map(({ excerpt, path }) => ({
        chunkId: excerpt,
        documentId: 'blhs',
        documentUpdatedAt: new Date('2026-01-01T00:00:00Z'),
        excerpt,
        hierarchyPath: ['Bộ luật Hình sự', 'Chương I', ...path],
        identity: '100/2015/QH13',
        score: 0.8,
        title: 'Bộ luật Hình sự',
      })),
    );

    const result = await resolvePublicLawChatContext(input);
    expect(result?.search.references).toMatchObject([
      {
        articlePath: ['Chương I', 'Điều 2. Cơ sở'],
        chunkId: 'Trích đoạn điểm a',
        excerpts: ['Trích đoạn điểm a'],
        hierarchyPath: ['Bộ luật Hình sự', 'Chương I', 'Điều 2. Cơ sở', 'Khoản 1', 'Điểm a'],
        number: 1,
      },
      {
        articlePath: ['Chương I', 'Điều 3. Nguyên tắc'],
        excerpts: ['Trích đoạn Điều 3'],
        number: 2,
      },
      {
        articlePath: ['Chương I', 'Điều 2. Cơ sở'],
        excerpts: ['Trích đoạn điểm c'],
        hierarchyPath: ['Bộ luật Hình sự', 'Chương I', 'Điều 2. Cơ sở', 'Khoản 1', 'Điểm c'],
        number: 3,
      },
      { articlePath: ['Chương I', 'Điều 5. Hiệu lực'], excerpts: ['Trích đoạn Điều 5'], number: 4 },
    ]);
    const context = JSON.parse(result!.context!.split('\n').at(-1)!);
    expect(context.map(({ citation }: { citation: string }) => citation)).toEqual(
      [1, 2, 3, 4].map((number) => `[${number}](/public-documents/blhs)`),
    );
    expect(context[2].hierarchyPath.at(-1)).toBe('Điểm c');
    expect(context[2]).toMatchObject({ hierarchyPath: ['Điểm c'], parentPathFrom: 1 });
    expect(context[0].hierarchyPath).toContain('Khoản 1');
  });

  it('passes recent conversational text to the decision and skips unrelated agents and empty turns', async () => {
    mocks.decide.mockResolvedValue(decision(0.95, 0.9));
    mocks.retrieve.mockResolvedValue([]);
    const messages = [
      { content: 'Bộ luật Hình sự', role: 'user' },
      { content: 'Private tool output', role: 'tool' },
      { content: 'Điều đó áp dụng khi nào?', role: 'user' },
    ];
    await resolvePublicLawChatContext({ ...input, agentId: 'other-agent', messages });
    await resolvePublicLawChatContext({
      ...input,
      messages: [...messages, { content: '', role: 'user' }],
    });
    expect(mocks.decide).not.toHaveBeenCalled();

    await expect(resolvePublicLawChatContext({ ...input, messages })).resolves.toMatchObject({
      search: { status: 'empty' },
    });
    expect(mocks.decide.mock.calls[0][0].state.conversation).toEqual([messages[0], messages[2]]);
    expect(mocks.retrieve).toHaveBeenCalledExactlyOnceWith(
      input.db,
      'reader',
      'Bộ luật Hình sự\nĐiều đó áp dụng khi nào?',
      expect.any(AbortSignal),
      { mode: 'hybrid', reportStep: expect.any(Function), topK: 5 },
    );
  });

  it('continues with an explicit lack of evidence when a chosen lookup fails', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockRejectedValue(new Error('Embedding provider offline'));

    await expect(resolvePublicLawChatContext(input)).resolves.toMatchObject({
      context: expect.stringContaining(
        'State specific legal rules, article numbers or penalties only',
      ),
      search: { status: 'failed' },
    });
  });

  it('propagates cancellation instead of proceeding to the chat model', async () => {
    const controller = new AbortController();
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockImplementation(async () => {
      controller.abort();
      return [];
    });

    await expect(
      resolvePublicLawChatContext({ ...input, signal: controller.signal }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
