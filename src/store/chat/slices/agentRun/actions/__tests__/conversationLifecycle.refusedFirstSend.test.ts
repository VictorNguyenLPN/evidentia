import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getDraft } from '@/features/ChatInput/draftStorage';
import { agentService } from '@/services/agent';
import { aiChatService } from '@/services/aiChat';
import { agentRunSelectors } from '@/store/chat/selectors';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { getSessionStoreState } from '@/store/session';
import { useUserStore } from '@/store/user';

import { useChatStore } from '../../../../store';
import { createMockAgentConfig, TEST_IDS } from './fixtures';
import { resetTestEnvironment, setupMockSelectors, spyOnMessageService } from './utils';

vi.mock('../transports/hetero/heterogeneousAgentExecutor', () => ({
  executeHeterogeneousAgent: vi.fn(),
}));

vi.mock('@/libs/trpc/client', () => ({
  lambdaClient: {
    session: { updateSession: { mutate: vi.fn().mockResolvedValue(undefined) } },
  },
}));

const typedDraft = {
  root: {
    children: [{ children: [{ text: 'hello', type: 'text' }], type: 'paragraph' }],
    type: 'root',
  },
};

beforeEach(() => {
  resetTestEnvironment();
  setupMockSelectors();
  spyOnMessageService();
  localStorage.clear();
  vi.spyOn(getSessionStoreState(), 'triggerSessionUpdate').mockResolvedValue(undefined);
  vi.spyOn(agentService, 'getAgentConfigById').mockResolvedValue(createMockAgentConfig() as any);
  useUserStore.setState({ workspaceUserPreference: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendMessage refused by the server on a new topic', () => {
  // ROOT CAUSE:
  //
  // A first send mints a topic, and its operation, error notice and restored
  // draft are all keyed by that topic. When the server refuses to start the run
  // (for example, too many runs already in flight), the minted topic rolls back
  // and the composer returns to the blank conversation, whose key holds neither.
  //
  // Before the fix, the user saw no notice and lost the typed message.
  it.each(['gateway', 'client'] as const)(
    'keeps the notice and draft after a failed %s send',
    async (runtime) => {
      const { result } = renderHook(() => useChatStore());
      const agentId = TEST_IDS.SESSION_ID;
      const error = new Error('Could not start the conversation');
      const gatewaySend = vi.fn().mockRejectedValue(error);
      const clientSend = vi.spyOn(aiChatService, 'sendMessageInServer').mockRejectedValue(error);
      const editor = {
        clearContent: vi.fn(),
        getJSONState: vi.fn(() => typedDraft),
        getMarkdownContent: vi.fn(() => 'hello'),
        setDocument: vi.fn(),
        setJSONState: vi.fn(),
      };

      act(() => {
        useChatStore.setState({
          activeAgentId: agentId,
          activeTopicId: null,
          executeClientAgent: vi.fn(),
          executeGatewayAgent: gatewaySend,
          isGatewayModeEnabled: () => runtime === 'gateway',
          mainInputEditor: editor as any,
          refreshMessages: vi.fn(),
          refreshTopic: vi.fn(),
        });
      });

      await act(async () => {
        await result.current.sendMessage({
          context: { agentId, threadId: null, topicId: null },
          message: 'hello',
        });
      });

      expect(runtime === 'gateway' ? gatewaySend : clientSend).toHaveBeenCalledOnce();
      const state = useChatStore.getState();
      expect(state.activeTopicId).toBeNull();
      expect(agentRunSelectors.isCurrentSendMessageError(state)).toBe(error.message);
      expect(getDraft(messageMapKey({ agentId, threadId: null, topicId: null }))).toEqual(
        typedDraft,
      );
    },
  );
});
