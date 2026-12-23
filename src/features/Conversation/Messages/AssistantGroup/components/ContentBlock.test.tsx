/**
 * @vitest-environment happy-dom
 */
import { HeterogeneousAgentSessionErrorCode } from '@lobechat/electron-client-ipc';
import type { PublicLawSearch } from '@lobechat/types';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ContentBlock } from './ContentBlock';
import { isEmptyBlock } from './groupChain';

const continueGenerationMock = vi.fn();
const deleteDBMessageMock = vi.fn();
const continueHeteroAfterErrorMock = vi.fn();
const retryFailedAssistantStepMock = vi.fn();
const navigateMock = vi.fn();
let isInReasoningMock = false;
let persistedFinishTypeMock: string | undefined;
let publicLawSearchMock: PublicLawSearch | undefined;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: {
      language: 'en-US',
      resolvedLanguage: 'en-US',
    },
    t: (key: string) => key,
  }),
}));

vi.mock(import('react-router'), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigateMock,
}));

vi.mock('@/business/client/hooks/useBusinessErrorAlertConfig', () => ({
  default: () => undefined,
}));

vi.mock('@/business/client/hooks/useBusinessErrorContent', () => ({
  default: () => ({ errorType: undefined, hideMessage: false }),
}));

vi.mock('@/business/client/hooks/useRenderBusinessChatErrorMessageExtra', () => ({
  default: () => undefined,
}));

vi.mock('@/business/client/components/AssistantMessageNotice', () => ({
  default: ({ finishType }: { finishType?: string }) =>
    finishType ? <div>{`notice:${finishType}`}</div> : null,
}));

vi.mock('@/features/Electron/HeterogeneousAgent/StatusGuide', () => ({
  HeterogeneousAgentStatusGuide: ({
    agentType,
    error,
    onRetry,
  }: {
    agentType?: string;
    error?: { code?: string };
    onRetry?: () => void;
  }) => (
    <div>
      {`guide:${agentType}:${error?.code}`}
      <button type="button" onClick={onRetry}>
        guide-retry
      </button>
    </div>
  ),
}));

vi.mock('@/hooks/useProviderName', () => ({
  useProviderName: () => 'Mock Provider',
}));

vi.mock('@/libs/next/dynamic', () => ({
  dynamic: () => () => <div>dynamic</div>,
}));

vi.mock('@/store/serverConfig', () => ({
  serverConfigSelectors: {
    enableBusinessFeatures: () => false,
  },
  useServerConfigStore: (selector: (s: unknown) => unknown) => selector({}),
}));

vi.mock('@/components/ErrorBoundary', () => ({
  SafeBoundary: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

vi.mock('../../../ChatItem/components/ErrorContent', () => ({
  ErrorContent: ({
    customErrorRender,
    error,
  }: {
    customErrorRender?: (error: Record<string, unknown>) => ReactNode;
    error?: Record<string, unknown>;
  }) => <>{customErrorRender ? customErrorRender(error || {}) : error?.message}</>,
}));

vi.mock('../../components/ImageFileListViewer', () => ({
  ImageFileListViewer: () => <div>images</div>,
}));

vi.mock('../../components/Reasoning', async (importOriginal) => ({
  // keep the real hasRenderableReasoning predicate — these tests exercise it
  ...(await importOriginal<Record<string, unknown>>()),
  Reasoning: () => <div>reasoning</div>,
}));

vi.mock('../Tools', () => ({
  Tools: () => <div>tools</div>,
}));

vi.mock('./MessageContent', () => ({
  MessageContent: () => <div>message content</div>,
}));

vi.mock('../../../store', () => ({
  contextSelectors: {
    agentId: () => undefined,
    topicId: () => undefined,
  },
  dataSelectors: {
    getDbMessageById: (id: string) => (s: { dbMessages: { id: string }[] }) =>
      s.dbMessages.find((message) => message.id === id),
    getDisplayMessageById: () => () => ({ parentId: 'user-1' }),
  },
  messageStateSelectors: {
    isMessageInReasoning: () => () => isInReasoningMock,
  },
  useConversationStore: (selector: (state: unknown) => unknown) =>
    selector({
      continueGeneration: continueGenerationMock,
      continueHeteroAfterError: continueHeteroAfterErrorMock,
      deleteDBMessage: deleteDBMessageMock,
      retryFailedAssistantStep: retryFailedAssistantStepMock,
      dbMessages: [
        {
          id: 'block-1',
          metadata: { finishType: persistedFinishTypeMock },
          search: { publicLaw: publicLawSearchMock },
        },
        {
          id: 'launcher',
          tools: [
            {
              apiName: 'Agent',
              arguments: JSON.stringify({ description: 'Outbound audit' }),
              id: 'call-agent',
            },
          ],
        },
      ],
      heteroOverloadRetryAttempts: {},
      internal_beginHeteroOverloadWait: vi.fn(),
      internal_endHeteroOverloadWait: vi.fn(),
      isHeteroOverloadWaitAborted: () => false,
      markHeteroOverloadRetryExhausted: vi.fn(),
      recordHeteroOverloadRetry: vi.fn(),
      resetHeteroOverloadRetry: vi.fn(),
    }),
}));

describe('AssistantGroup ContentBlock', () => {
  beforeEach(() => {
    continueGenerationMock.mockClear();
    deleteDBMessageMock.mockClear();
    continueHeteroAfterErrorMock.mockClear();
    retryFailedAssistantStepMock.mockClear();
    navigateMock.mockClear();
    isInReasoningMock = false;
    persistedFinishTypeMock = undefined;
    publicLawSearchMock = undefined;
  });

  it('shows the compact lookup steps before answer reasoning', () => {
    const decisionExplanation = 'The request asks for a relevant public provision.';
    publicLawSearchMock = {
      decisionExplanation,
      processingSteps: [
        { kind: 'dense', status: 'found' },
        { kind: 'bm25', status: 'found' },
        { kind: 'hybrid', status: 'found' },
        { kind: 'graph', status: 'empty' },
      ],
      status: 'found',
    };

    render(
      <ContentBlock
        assistantId="assistant-1"
        content="Answer"
        id="block-1"
        reasoning={{ content: 'Reviewing the source returned by the search.' }}
        tools={[
          {
            apiName: 'inspect',
            arguments: '{}',
            id: 'call-1',
            identifier: 'fixture',
            type: 'default',
          },
        ]}
      />,
    );

    expect(screen.queryByText(decisionExplanation)).not.toBeInTheDocument();
    const ordered = [
      screen.getByText('publicLawSearch.step.dense'),
      screen.getByText('publicLawSearch.step.bm25'),
      screen.getByText('publicLawSearch.step.hybrid'),
      screen.getByText('publicLawSearch.step.graph'),
      screen.getByText('publicLawSearch.stepStatus.empty'),
      screen.getByText('publicLawSearch.found'),
      screen.getByText('reasoning'),
      screen.getByText('tools'),
    ];
    for (const [index, next] of ordered.slice(1).entries()) {
      expect(ordered[index].compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }
  });

  it('shows retrieved law references under an empty Gemini recitation error', () => {
    publicLawSearchMock = {
      references: [
        {
          documentId: 'law-1',
          excerpts: ['Evidence text'],
          hierarchyPath: ['Law 1', 'Điều 123'],
          identity: '1/2025',
          number: 1,
          title: 'Law 1',
        },
      ],
      status: 'found',
    };

    render(
      <ContentBlock
        assistantId="assistant-1"
        content=""
        id="block-1"
        error={{
          body: { context: { finishReason: 'RECITATION' }, provider: 'google' },
          type: 'ProviderContentPolicyViolation',
        }}
      />,
      { wrapper: MemoryRouter },
    );

    expect(screen.getByRole('region', { name: 'publicLawSearch.retrievedSources' })).toBeVisible();
    expect(screen.getByText(/Điều 123/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Law 1' })).toHaveAttribute(
      'href',
      '/public-documents/law-1',
    );
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it.each(['skipped', 'unavailable'] as const)(
    'shows only the reported status when %s',
    (status) => {
      publicLawSearchMock = { status };

      render(<ContentBlock assistantId="assistant-1" content="Answer" id="block-1" />);

      expect(screen.getByRole('status')).toHaveTextContent(`publicLawSearch.${status}`);
      expect(screen.queryByText('publicLawSearch.decision')).not.toBeInTheDocument();
    },
  );

  it('shows the skip decision and its explanation without a lookup', () => {
    const decisionExplanation = 'The request is a greeting.';
    publicLawSearchMock = { decisionExplanation, status: 'skipped' };

    render(<ContentBlock assistantId="assistant-1" content="Hello" id="block-1" />);

    expect(screen.getByRole('status')).toHaveTextContent('publicLawSearch.skipped');
    expect(screen.getByText(decisionExplanation)).toBeVisible();
  });

  it('shows the web decision separately when the legal library was skipped', () => {
    const explanation = 'Verify the current university affiliation.';
    publicLawSearchMock = { status: 'skipped', webDecision: { explanation, selected: true } };

    render(<ContentBlock assistantId="assistant-1" content="Public profile" id="block-1" />);

    expect(screen.getByRole('status')).toHaveTextContent('publicLawSearch.skipped');
    expect(screen.getByRole('status')).toHaveTextContent('publicLawSearch.webSelected');
    expect(screen.getByText(explanation)).toBeVisible();
  });

  it('names the finished task above a wake-up step', () => {
    const metadata = {
      signal: { sourceToolCallId: 'call-agent', sourceToolName: 'Agent', type: 'task-completion' },
    } as any;

    const { rerender } = render(
      <ContentBlock
        showTaskCompletionNotice
        assistantId="assistant-1"
        content="C is done"
        id="wake-1"
        metadata={metadata}
      />,
    );

    expect(screen.getByText('taskCompletion.title')).toBeInTheDocument();

    rerender(
      <ContentBlock
        assistantId="assistant-1"
        content="C is done"
        id="wake-1"
        metadata={metadata}
      />,
    );

    expect(screen.queryByText('taskCompletion.title')).not.toBeInTheDocument();
  });

  it('reads the persisted finish reason when the grouped block projection is stale', () => {
    persistedFinishTypeMock = 'refusal';

    render(<ContentBlock assistantId="assistant-1" content="final answer" id="block-1" />);

    expect(screen.getByText('notice:refusal')).toBeInTheDocument();
  });

  it('prefers the current block finish reason while persistence catches up', () => {
    persistedFinishTypeMock = 'end_turn';

    render(
      <ContentBlock
        assistantId="assistant-1"
        content="final answer"
        id="block-1"
        metadata={{ finishType: 'refusal' }}
      />,
    );

    expect(screen.getByText('notice:refusal')).toBeInTheDocument();
  });

  it('renders a terminal notice when the grouped block has no content', () => {
    persistedFinishTypeMock = 'RECITATION';
    expect(
      isEmptyBlock({ content: '', id: 'block-1', metadata: { finishType: 'RECITATION' } }),
    ).toBe(false);

    render(<ContentBlock assistantId="assistant-1" content="" id="block-1" />);

    expect(screen.getByText('notice:RECITATION')).toBeInTheDocument();
    expect(screen.queryByText('message content')).not.toBeInTheDocument();
  });

  it('delegates a retry to the store instead of hand-rolling delete + continue', () => {
    render(
      <ContentBlock
        assistantId="assistant-1"
        content=""
        id="block-1"
        error={
          {
            body: {
              agentType: 'claude-code',
              code: HeterogeneousAgentSessionErrorCode.Overloaded,
              message: 'API Error: 529 overloaded_error',
              stderr: 'API Error: 529 overloaded_error',
            },
            message: 'API Error: 529 overloaded_error',
            type: 'AgentRuntimeError',
          } as any
        }
      />,
    );

    screen.getByRole('button', { name: 'guide-retry' }).click();

    // The component must not decide anything itself. It used to delete the failed
    // block and then call `continueGeneration`, which could silently find nothing
    // to continue and leave the turn deleted with nothing running. The store owns
    // the routing (hetero resume / continue in place / replace the turn) because
    // only it can guarantee a terminal outcome.
    expect(retryFailedAssistantStepMock).toHaveBeenCalledWith('assistant-1', 'block-1');
    expect(deleteDBMessageMock).not.toHaveBeenCalled();
    expect(continueGenerationMock).not.toHaveBeenCalled();
  });

  it('uses the shared message error renderer for heterogeneous agent errors', () => {
    render(
      <ContentBlock
        assistantId="assistant-1"
        content=""
        id="block-1"
        error={
          {
            body: {
              agentType: 'claude-code',
              code: HeterogeneousAgentSessionErrorCode.RateLimit,
              message: "You've hit your limit · resets 2:50pm (Asia/Shanghai)",
              rateLimitInfo: {
                rateLimitType: 'five_hour',
                resetsAt: 1_778_741_400,
                status: 'rejected',
              },
              stderr: "You've hit your limit · resets 2:50pm (Asia/Shanghai)",
            },
            message: "You've hit your limit · resets 2:50pm (Asia/Shanghai)",
            type: 'AgentRuntimeError',
          } as any
        }
      />,
    );

    expect(screen.getByText('guide:claude-code:rate_limit')).toBeInTheDocument();
  });

  it('does not render an empty reasoning card for signature-only reasoning', () => {
    // Some providers (e.g. DeepSeek over the Anthropic protocol) emit a thinking
    // block with only a signature_delta and zero thinking text. The signature is
    // persisted for multi-turn replay but must not render a card.
    render(
      <ContentBlock
        assistantId="assistant-1"
        content="final answer"
        id="block-1"
        reasoning={{ signature: '395a9e64-8cfb-4e4b-a8b8-f11f5d5e2181' }}
      />,
    );

    expect(screen.queryByText('reasoning')).not.toBeInTheDocument();
    expect(screen.getByText('message content')).toBeInTheDocument();
  });

  it('renders reasoning when content is present alongside a signature', () => {
    render(
      <ContentBlock
        assistantId="assistant-1"
        content="final answer"
        id="block-1"
        reasoning={{ content: 'let me think', signature: 'sig' }}
      />,
    );

    expect(screen.getByText('reasoning')).toBeInTheDocument();
  });

  it('does not render a reasoning card for whitespace-only content', () => {
    render(
      <ContentBlock
        assistantId="assistant-1"
        content="final answer"
        id="block-1"
        reasoning={{ content: '   ' }}
      />,
    );

    expect(screen.queryByText('reasoning')).not.toBeInTheDocument();
  });

  it('renders multimodal reasoning that streams tempDisplayContent without content', () => {
    // StreamingHandler emits { isMultimodal, tempDisplayContent } with no content
    // while image reasoning parts stream — must not be treated as signature-only.
    render(
      <ContentBlock
        assistantId="assistant-1"
        content=""
        id="block-1"
        reasoning={{
          isMultimodal: true,
          tempDisplayContent: [{ image: 'data:image/png;base64,b64', type: 'image' }],
        }}
      />,
    );

    expect(screen.getByText('reasoning')).toBeInTheDocument();
  });

  it('renders nothing for an empty block waiting for its first stream chunk', () => {
    // A new step block mounts before any content/reasoning streams and before
    // the reasoning op starts. Rendering an empty wrapper would consume a flex
    // gap slot in the block list and visibly push the next sibling down.
    const { container } = render(
      <ContentBlock assistantId="assistant-1" content="" id="block-1" />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the streaming reasoning placeholder when no reasoning object exists yet', () => {
    isInReasoningMock = true;

    render(<ContentBlock assistantId="assistant-1" content="" id="block-1" />);

    expect(screen.getByText('reasoning')).toBeInTheDocument();
  });

  it('shows answer content once the reasoning phase has ended', () => {
    const block = () => (
      <ContentBlock
        assistantId="assistant-1"
        content="Answer"
        id="block-1"
        reasoning={{ content: 'Reasoning' }}
      />
    );
    isInReasoningMock = true;
    const { rerender } = render(block());
    expect(screen.getByText('reasoning')).toBeInTheDocument();
    expect(screen.queryByText('message content')).not.toBeInTheDocument();

    isInReasoningMock = false;
    rerender(block());
    expect(screen.getByText('reasoning')).toBeInTheDocument();
    expect(screen.getByText('message content')).toBeInTheDocument();
  });

  it('renders the error below the content when a turn errors after streaming content', () => {
    render(
      <ContentBlock
        assistantId="assistant-1"
        content="The assistant already wrote this before the turn died."
        id="block-1"
        error={
          {
            body: {
              agentType: 'claude-code',
              code: HeterogeneousAgentSessionErrorCode.RateLimit,
              message: "You've hit your limit · resets 2:50pm (Asia/Shanghai)",
              rateLimitInfo: {
                rateLimitType: 'five_hour',
                resetsAt: 1_778_741_400,
                status: 'rejected',
              },
              stderr: "You've hit your limit · resets 2:50pm (Asia/Shanghai)",
            },
            message: "You've hit your limit · resets 2:50pm (Asia/Shanghai)",
            type: 'AgentRuntimeError',
          } as any
        }
      />,
    );

    // Content is preserved AND the error is surfaced, instead of being dropped.
    expect(screen.getByText('message content')).toBeInTheDocument();
    expect(screen.getByText('guide:claude-code:rate_limit')).toBeInTheDocument();
  });

  it('keeps reasoning streamed before an error that cut the turn short', () => {
    render(
      <ContentBlock
        assistantId="assistant-1"
        content=""
        id="block-1"
        reasoning={{ content: 'Long reasoning before the step deadline' }}
        error={
          {
            body: { provider: 'anthropic' },
            message: 'LLM call stopped before the step invocation deadline',
            type: 'LlmStepTimeout',
          } as any
        }
      />,
    );

    expect(screen.getByText('reasoning')).toBeInTheDocument();
  });
});
