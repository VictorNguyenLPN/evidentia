import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VoiceMessage } from './index';
import type * as VoiceMessageCapability from './useVoiceMessageCapability';

const mocks = vi.hoisted(() => ({
  canRecordVoiceMessage: true,
  listeners: new Set<() => void>(),
  send: vi.fn(() => true),
  setMode: vi.fn(),
  stop: vi.fn(),
  reset: vi.fn(),
}));
vi.mock('@/store/user', () => ({ useUserStore: () => true }));
vi.mock('../hooks/useAgentId', () => ({ useAgentId: () => 'agent' }));
vi.mock('../hooks/useEffectiveModel', () => ({ useEffectiveModel: () => ({}) }));
vi.mock('./useVoiceMessageCapability', async (importOriginal) => ({
  ...(await importOriginal<typeof VoiceMessageCapability>()),
  useVoiceMessageCapability: () => true,
}));
vi.mock('../store', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useChatInputStore: () => {
      const allowed = useSyncExternalStore(
        (listener) => {
          mocks.listeners.add(listener);
          return () => {
            mocks.listeners.delete(listener);
          };
        },
        () => mocks.canRecordVoiceMessage,
      );
      return ['voiceMessage', allowed, mocks.send, {}, mocks.setMode];
    },
    useStoreApi: () => ({ getState: () => ({ setActiveAudioInputMode: mocks.setMode }) }),
  };
});
vi.mock('./useVoiceMessageRecorder', () => ({
  useVoiceMessageRecorder: () => ({
    durationMs: 2000,
    minDurationMs: 1000,
    reset: mocks.reset,
    status: 'recording',
    stop: mocks.stop,
    waveform: [],
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.canRecordVoiceMessage = true;
});

describe('voice message send', () => {
  it.each([true, false])(
    'checks current capability after stop resolves (allowed: %s)',
    async (allowed) => {
      let finish!: (recording: { durationMs: number }) => void;
      mocks.stop.mockReturnValue(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      render(<VoiceMessage />);
      fireEvent.click(screen.getByTestId('voice-message-send'));
      expect(mocks.stop).toHaveBeenCalledOnce();
      act(() => {
        mocks.canRecordVoiceMessage = allowed;
        for (const listener of mocks.listeners) listener();
      });
      await act(async () => finish({ durationMs: 2000 }));
      expect(mocks.send).toHaveBeenCalledTimes(allowed ? 1 : 0);
      expect(mocks.reset).toHaveBeenCalledTimes(allowed ? 1 : 0);
    },
  );
});
