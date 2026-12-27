import { ModelEmptyError } from '@lobechat/model-runtime';
import { normalizeChatMessageError } from '@lobechat/model-runtime/errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { chatService } from '@/services/chat';
import { messageService } from '@/services/message';

import type { ChatStore } from '../../store';
import { ClientLLMTransport } from './ClientLLMTransport';

const createContentPolicyFailure = () => ({
  error: {
    message: 'The content may contain prohibited content. Please adjust it and try again.',
    type: 'ProviderContentPolicyViolation',
  },
  events: [],
  interrupted: false,
});

// A grounding-only completion streams no text into `content`, but carries
// citation metadata and burns real output tokens. The stream (driven via
// `chatService.getChatCompletion`) finishes with `grounding` + `usage`, and the
// StreamingHandler surfaces the grounding as `metadata.search`.
const grounding = { citations: ['https://example.com'] } as any;
const usage = { cost: 5.980_015, totalOutputTokens: 25_220 } as any;

let finishGrounding: unknown = grounding;

vi.mock('@/services/chat', () => ({
  chatService: {
    getChatCompletion: vi.fn(async (_params: any, options: any) => {
      await options.onFinish?.('', {
        grounding: finishGrounding,
        traceId: 'trace-1',
        type: 'stop',
        usage,
      });
    }),
  },
}));

vi.mock('@/store/file/store', () => ({ getFileStoreState: () => ({}) }));
vi.mock('@/services/message', () => ({
  messageService: { batchMutateOrThrow: vi.fn(async () => {}) },
}));

vi.mock('../StreamingHandler', () => ({
  StreamingHandler: class {
    handleFinish(finishData: any) {
      return {
        content: '',
        finishType: finishData.type,
        isFunctionCall: false,
        metadata: { search: finishData.grounding ?? undefined, usage: finishData.usage },
        toolCalls: [],
        tools: [],
        usage: finishData.usage,
      };
    }
    getOutput() {
      return '';
    }
    getThinkingContent() {
      return '';
    }
    getContentParts() {
      return [];
    }
    getReasoningParts() {
      return [];
    }
    handleChunk() {}
    hasContentImages() {
      return false;
    }
    hasReasoningImages() {
      return false;
    }
  },
}));

const createTransport = (context: Record<string, unknown> = {}) => {
  const operation = {
    abortController: new AbortController(),
    context: { agentId: 'agent-1', topicId: 'topic-1', ...context },
    status: 'running',
  };
  const store = {
    associateMessageWithOperation: vi.fn(),
    completeOperation: vi.fn(),
    failOperation: vi.fn(),
    internal_dispatchMessage: vi.fn(),
    internal_toggleToolCallingStreaming: vi.fn(),
    internal_transformToolCalls: vi.fn((calls: unknown) => calls),
    operations: { 'op-1': operation },
    startOperation: vi.fn(() => ({ operationId: 'reasoning-op' })),
    updateTopicStatus: vi.fn().mockResolvedValue(undefined),
  } as unknown as ChatStore;

  return {
    store,
    transport: new ClientLLMTransport({
      get: () => store,
      operationId: 'op-1',
      session: { assistantMessageId: 'msg-1' } as any,
    }),
  };
};

const input = {
  attempt: 1,
  context: {
    messages: [],
    modelParameters: { options: {}, params: {} },
    resolvedTools: { tools: [] },
  },
  events: [],
  maxAttempts: 3,
  model: 'gpt-5.6-sol',
  provider: 'lobehub',
  state: {},
} as any;

describe('ClientLLMTransport.stream · conversation affinity', () => {
  it('keeps compression requests scoped to the operation when the active topic changes', async () => {
    const { store, transport } = createTransport();
    store.activeTopicId = 'other-topic';
    vi.mocked(chatService.getChatCompletion).mockClear();

    for (let i = 0; i < 2; i++) {
      await transport.stream({ messages: [], model: 'glm-5', provider: 'opencodecodingplan' });
    }

    expect(chatService.getChatCompletion).toHaveBeenCalledTimes(2);
    for (const [, options] of vi.mocked(chatService.getChatCompletion).mock.calls) {
      expect(options?.topicId).toBe('topic-1');
      // The summary's usage groups with the run that compressed its context.
      expect(options?.operationId).toBe('op-1');
    }
  });
});

describe('ClientLLMTransport.runAttempt · usage attribution', () => {
  it('sends the run operation id so the call usage groups with its run', async () => {
    vi.mocked(chatService.getChatCompletion).mockClear();
    await createTransport().transport.runAttempt(input);

    expect(vi.mocked(chatService.getChatCompletion).mock.calls[0][1]?.operationId).toBe('op-1');
  });

  it('preserves the Google recitation reason in the error saved with the chat message', async () => {
    const body = {
      context: { finishReason: 'RECITATION' },
      message: 'Gemini flagged the answer for recitation.',
      provider: 'google',
    };
    vi.mocked(chatService.getChatCompletion).mockImplementationOnce(async (_payload, options) => {
      options?.onErrorHandle?.({ body, type: 'ProviderContentPolicyViolation' });
    });

    const { transport } = createTransport();
    const result = await transport.runAttempt({ ...input, provider: 'google' });
    if (result.ok) throw new Error('Expected the provider to reject the answer');

    const savedError = normalizeChatMessageError(result.error);
    expect(savedError).toMatchObject({
      body,
      message: body.message,
      type: 'ProviderContentPolicyViolation',
    });
    expect(savedError.body).not.toHaveProperty('stack');
    expect(transport.retryPolicy.classifyError(result.error).kind).toBe('stop');
  });
});

describe('ClientLLMTransport.runAttempt · empty-completion grounding guard', () => {
  beforeEach(() => {
    finishGrounding = grounding;
  });

  it('preserves attachment citations after a web tool call on the same turn', async () => {
    const { transport } = createTransport();
    const publicLaw = {
      attachmentAssessment: 'insufficient',
      references: [
        {
          attachment: { endLine: 1, index: 1, startLine: 1 },
          documentId: 'file',
          excerpts: ['Contract term'],
          identity: '',
          number: 1,
          title: 'Contract',
        },
      ],
      status: 'skipped',
      webDecision: { selected: true },
    };
    finishGrounding = { publicLaw };
    await transport.runAttempt(input);
    finishGrounding = grounding;
    const state = {
      messages: [{ id: 'user-1', role: 'user' }],
      metadata: { webOnlyDecisionMessageId: 'user-1' },
    };
    const result = await transport.runAttempt({ ...input, state });
    expect(result.output.grounding).toEqual({ ...grounding, publicLaw });
    const request = vi.mocked(chatService.getChatCompletion).mock.calls.at(-1)?.[0];
    expect(JSON.stringify(request?.messages)).toContain('[1](#attachment-1)');
    const next = await transport.runAttempt({
      ...input,
      state: { ...state, messages: [{ id: 'user-2', role: 'user' }] },
    });
    expect(next.output.grounding).toEqual(grounding);
  });

  it('keeps a grounding-only completion (empty content, positive output tokens) as a success', async () => {
    finishGrounding = grounding;
    const result = await createTransport().transport.runAttempt(input);

    expect(result.ok).toBe(true);
    expect(result.output.grounding).toEqual(grounding);
  });

  it.each([
    { sources: [{ documentId: 'law-1', identity: '1/2025', title: 'Law 1' }], status: 'found' },
    { processingSteps: [{ kind: 'decision', status: 'found' }], status: 'skipped' },
    { processingSteps: [{ kind: 'dense', status: 'failed' }], status: 'failed' },
  ])(
    'stores $status processing separately from a Gemini error arriving before the stream',
    async (publicLaw) => {
      const body = { context: { finishReason: 'RECITATION' }, provider: 'google' };
      vi.mocked(chatService.getChatCompletion).mockImplementationOnce(async (_params, options) => {
        options?.onErrorHandle?.({
          body: { ...body, publicLaw },
          type: 'ProviderContentPolicyViolation',
        });
      });

      const { store, transport } = createTransport();
      const result = await transport.runAttempt(input);

      expect(messageService.batchMutateOrThrow).toHaveBeenCalledWith([
        { id: 'msg-1', type: 'updateMessage', value: { search: { publicLaw } } },
      ]);
      expect(store.internal_dispatchMessage).toHaveBeenCalledWith(
        { id: 'msg-1', type: 'updateMessage', value: { search: { publicLaw } } },
        { operationId: 'op-1' },
      );
      expect(result).toMatchObject({ error: { body }, ok: false });
      expect(result.ok === false && result.error).not.toHaveProperty('body.publicLaw');
    },
  );

  it('still flags a truly empty completion (no content, no grounding) as ModelEmptyError', async () => {
    finishGrounding = null;
    const { transport } = createTransport();
    const result = await transport.runAttempt(input);

    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.error).toBeInstanceOf(ModelEmptyError);
      expect((result.error as ModelEmptyError).diagnostics).toMatchObject({ cost: 5.980_015 });
      expect(transport.retryPolicy.classifyError(result.error).kind).toBe('stop');
    }
  });
});

describe('ClientLLMTransport.retryPolicy.onError · terminal operation teardown', () => {
  it('writes the message error and fails the running operation immediately', () => {
    const { store, transport } = createTransport();

    transport.retryPolicy.onError?.({
      error: {
        body: {
          message: 'The content may contain prohibited content. Please adjust it and try again.',
          provider: 'google',
        },
        message: 'The content may contain prohibited content. Please adjust it and try again.',
        type: 'ProviderContentPolicyViolation',
      },
      events: [],
      interrupted: false,
    });

    expect(store.internal_dispatchMessage).toHaveBeenCalledWith(
      {
        id: 'msg-1',
        type: 'updateMessage',
        value: {
          error: expect.objectContaining({
            message: 'The content may contain prohibited content. Please adjust it and try again.',
            type: 'ProviderContentPolicyViolation',
          }),
        },
      },
      { operationId: 'op-1' },
    );
    expect(store.failOperation).toHaveBeenCalledWith('op-1', {
      message: 'The content may contain prohibited content. Please adjust it and try again.',
      type: 'ProviderContentPolicyViolation',
    });
    expect(store.updateTopicStatus).toHaveBeenCalledWith({
      agentId: 'agent-1',
      groupId: undefined,
      status: 'active',
      topicId: 'topic-1',
    });
  });

  it('resets group-scoped topic status with the operation scope', () => {
    const { store, transport } = createTransport({
      groupId: 'group-1',
      scope: 'group',
    });

    transport.retryPolicy.onError?.(createContentPolicyFailure());

    expect(store.updateTopicStatus).toHaveBeenCalledWith({
      agentId: 'agent-1',
      groupId: 'group-1',
      scope: 'group',
      status: 'active',
      topicId: 'topic-1',
    });
  });

  it('does not fail the operation when the run was interrupted by the user', () => {
    const { store, transport } = createTransport();

    transport.retryPolicy.onError?.({
      error: { message: 'aborted', type: 'AbortError' },
      events: [],
      interrupted: true,
    });

    expect(store.internal_dispatchMessage).not.toHaveBeenCalled();
    expect(store.failOperation).not.toHaveBeenCalled();
    expect(store.updateTopicStatus).not.toHaveBeenCalled();
  });

  it('does not fail an operation that is no longer running', () => {
    const { store, transport } = createTransport();
    store.operations['op-1'].status = 'cancelled';

    transport.retryPolicy.onError?.(createContentPolicyFailure());

    expect(store.internal_dispatchMessage).toHaveBeenCalled();
    expect(store.failOperation).not.toHaveBeenCalled();
    expect(store.updateTopicStatus).not.toHaveBeenCalled();
  });

  it('does not reset topic status for nested sub-agent operations', () => {
    const { store, transport } = createTransport({ scope: 'sub_agent' });

    transport.retryPolicy.onError?.(createContentPolicyFailure());

    expect(store.failOperation).toHaveBeenCalled();
    expect(store.updateTopicStatus).not.toHaveBeenCalled();
  });
});
