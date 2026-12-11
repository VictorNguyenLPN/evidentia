import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTopicModelSwitch } from './useTopicModelSwitch';

interface ModelPin {
  model: string;
  provider: string;
}

const state = vi.hoisted(() => ({
  agentId: 'ordinary-agent',
  /** `undefined`: the host publishes no topic; `null`: its conversation has none. */
  composerTopicId: undefined as string | null | undefined,
  globalActiveTopicId: undefined as string | undefined,
  pendingNewTopicLlm: undefined as (ModelPin & { agentId: string }) | undefined,
  selectModel: vi.fn(),
  setPendingNewTopicLlm: vi.fn(),
  topicModels: {} as Record<string, ModelPin>,
  updateTopicModel: vi.fn(),
}));

vi.mock('../../store', () => ({
  useChatInputStore: (selector: (s: object) => unknown) =>
    selector({ agentId: state.agentId, topicId: state.composerTopicId }),
}));

vi.mock('@/store/agent', () => ({
  useAgentStore: () => 'evid-ai',
}));

// Store boundary: the real topic selectors run against this state.
vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (s: object) => unknown) =>
    selector({
      activeTopicId: state.globalActiveTopicId,
      pendingNewTopicLlm: state.pendingNewTopicLlm,
      setPendingNewTopicLlm: state.setPendingNewTopicLlm,
      topicDataMap: {},
      useFetchTopicDetail: () => {},
      topicDetailMap: Object.fromEntries(
        Object.entries(state.topicModels).map(([id, pin]) => [id, { id, ...pin }]),
      ),
      updateTopicModel: state.updateTopicModel,
    }),
}));

const picked = { model: 'picked-model', provider: 'picked' };

const renderSwitch = (canSelectModel = true, usesExecutorRole = false) =>
  renderHook(() =>
    useTopicModelSwitch({
      canSelectModel,
      model: 'agent-model',
      provider: 'agent-provider',
      selectModel: state.selectModel,
      usesExecutorRole,
    }),
  );

beforeEach(() => {
  state.agentId = 'ordinary-agent';
  state.composerTopicId = undefined;
  state.globalActiveTopicId = 'outer-topic';
  state.topicModels = {
    'outer-topic': { model: 'outer-model', provider: 'outer-provider' },
    'own-topic': { model: 'own-model', provider: 'own-provider' },
  };
  state.selectModel.mockReset();
  state.pendingNewTopicLlm = undefined;
  state.setPendingNewTopicLlm.mockReset();
  state.updateTopicModel.mockReset();
});

describe('useTopicModelSwitch', () => {
  it('chooses a draft LLM for Evid AI without altering the default LLM', async () => {
    state.agentId = 'evid-ai';
    state.composerTopicId = null;
    const { result, rerender } = renderSwitch(true, true);
    await act(() => result.current.switchModel(picked));
    expect(state.setPendingNewTopicLlm).toHaveBeenCalledWith({ ...picked, agentId: 'evid-ai' });
    expect(state.selectModel).not.toHaveBeenCalled();

    state.pendingNewTopicLlm = { ...picked, agentId: 'evid-ai' };
    rerender();
    expect(result.current).toMatchObject(picked);
  });
  // A page copilot embedded beside a chat runs with `topicId: null` while the
  // outer chat's topic is still the global active one.
  it('shows and switches the agent model when the composer conversation has no topic', async () => {
    state.composerTopicId = null;
    const { result } = renderSwitch();

    expect(result.current).toMatchObject({ model: 'agent-model', provider: 'agent-provider' });
    await act(() => result.current.switchModel(picked));

    expect(state.selectModel).toHaveBeenCalledWith(picked);
    expect(state.updateTopicModel).not.toHaveBeenCalled();
  });

  it("shows and pins the composer's own topic, not the global active topic", async () => {
    state.composerTopicId = 'own-topic';
    const { result } = renderSwitch();

    expect(result.current).toMatchObject({ model: 'own-model', provider: 'own-provider' });
    await act(() => result.current.switchModel(picked));

    expect(state.updateTopicModel).toHaveBeenCalledWith('own-topic', picked);
    expect(state.selectModel).not.toHaveBeenCalled();
  });

  it('follows the global active topic when the host publishes no topic', async () => {
    const { result } = renderSwitch();

    expect(result.current).toMatchObject({ model: 'outer-model', provider: 'outer-provider' });
    await act(() => result.current.switchModel(picked));

    expect(state.updateTopicModel).toHaveBeenCalledWith('outer-topic', picked);
  });

  it('ignores a switch when the model cannot be selected', async () => {
    state.composerTopicId = 'own-topic';
    const { result } = renderSwitch(false);

    await act(() => result.current.switchModel(picked));

    expect(state.updateTopicModel).not.toHaveBeenCalled();
    expect(state.selectModel).not.toHaveBeenCalled();
  });
});
