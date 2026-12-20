import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Operation } from '@/store/chat/slices/operation/types';
import type { ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import { ConversationStatus } from './ConversationStatus';

const mock = vi.hoisted(() => ({
  chat: {} as ChatStore,
  context: { agentId: 'agent', topicId: 'visible' },
}));

vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (s: ChatStore) => unknown) => selector(mock.chat),
}));
vi.mock('../../store', () => ({
  contextSelectors: { context: (s: { context: object }) => s.context },
  useConversationStore: (selector: (s: { context: object }) => unknown) =>
    selector({ context: mock.context }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const operation = (
  type: Operation['type'],
  topicId = 'visible',
  status: Operation['status'] = 'running',
) =>
  ({
    context: { agentId: 'agent', topicId },
    id: `${type}-${topicId}`,
    metadata: { startTime: 1 },
    status,
    type,
  }) as Operation;

const publish = (...operations: Operation[]) => {
  mock.chat.operations = Object.fromEntries(operations.map((op) => [op.id, op]));
  mock.chat.operationsByContext = Object.groupBy(
    operations.map((op) => op.id),
    (id) => messageMapKey(mock.chat.operations[id].context),
  ) as ChatStore['operationsByContext'];
};

describe('ConversationStatus', () => {
  it('announces phases for this conversation and clears the status when the run ends', () => {
    const background = operation('reasoning', 'background');
    publish(background);
    const { rerender } = render(<ConversationStatus />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    for (const [type, expected] of [
      ['reasoning', 'reasoning'],
      ['toolCalling', 'toolCalling'],
      ['contextCompression', 'compressing'],
      ['autoRetryPending', 'retrying'],
      ['regenerate', 'retrying'],
    ] as const) {
      publish(background, operation(type));
      rerender(<ConversationStatus />);
      expect(screen.getByRole('status')).toHaveTextContent('opStatusTray.status.' + expected);
    }

    publish(background, operation('toolCalling', 'visible', 'completed'));
    rerender(<ConversationStatus />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
