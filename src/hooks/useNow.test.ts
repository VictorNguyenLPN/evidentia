import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useNow } from './useNow';

afterEach(() => vi.useRealTimers());

describe('useNow', () => {
  it('advances while active and stops on completion and unmount', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T00:00:00Z'));
    const { result, rerender, unmount } = renderHook(
      ({ interval }: { interval: number | undefined }) => useNow(interval),
      { initialProps: { interval: 1000 as number | undefined } },
    );
    const start = result.current;
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toBe(start + 3000);
    rerender({ interval: undefined });
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current).toBe(start + 3000);
    rerender({ interval: 1000 });
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(start + 9000);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('updates a quota clock when a reset comes due without remounting', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T00:00:00Z'));
    const { result } = renderHook(() => useNow(60_000));
    const resetsAt = result.current + 60_000;
    expect(result.current < resetsAt).toBe(true);
    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current >= resetsAt).toBe(true);
  });
});
