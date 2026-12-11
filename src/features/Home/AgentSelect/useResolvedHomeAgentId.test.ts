/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useResolvedHomeAgentId } from './useResolvedHomeAgentId';

const state = vi.hoisted(() => ({ builtinAgentIdMap: {} as Record<string, string> }));

vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (value: typeof state) => unknown) => selector(state),
}));

describe('useResolvedHomeAgentId', () => {
  it('follows the current scope’s inbox as it loads', () => {
    state.builtinAgentIdMap = { inbox: 'agt_personal_inbox' };
    const { result, rerender } = renderHook(() => useResolvedHomeAgentId());
    expect(result.current).toEqual({ agentId: 'agt_personal_inbox', isInbox: true });

    state.builtinAgentIdMap = {};
    rerender();
    expect(result.current).toEqual({ agentId: undefined, isInbox: false });

    state.builtinAgentIdMap = { inbox: 'agt_workspace_inbox' };
    rerender();
    expect(result.current).toEqual({ agentId: 'agt_workspace_inbox', isInbox: true });
  });
});
