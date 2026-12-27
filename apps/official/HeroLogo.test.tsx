import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HeroLogo } from './HeroLogo';

const { createLogoScene, scene } = vi.hoisted(() => {
  const scene = { dispose: vi.fn(), draw: vi.fn(), resize: vi.fn() };
  return { createLogoScene: vi.fn(() => scene), scene };
});

vi.mock('./logoScene', () => ({ createLogoScene, logoRotation: (turn: number) => turn }));

describe('HeroLogo', () => {
  let motion: EventTarget & { matches: boolean };
  let intersect: (isIntersecting: boolean) => void;
  const observe = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    motion = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => motion);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        disconnect() {}
        observe = observe;

        constructor(callback: IntersectionObserverCallback) {
          intersect = (isIntersecting) => {
            callback(
              [{ isIntersecting } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
          };
        }
      },
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        disconnect() {}
        observe() {}
      },
    );
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 640, 640),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses only the poster when desktop animation is unavailable', async () => {
    motion.matches = false;
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue();
    const { container } = render(<HeroLogo />);

    await act(async () => vi.runAllTimers());

    expect(container.querySelector('img')?.getAttribute('src')).toBe('/evidentia-logo-3d.webp');
    expect(observe).not.toHaveBeenCalled();
    expect(createLogoScene).not.toHaveBeenCalled();
  });

  it('starts the visible scene after the poster has painted and disposes it on resize', async () => {
    let finishDecode!: () => void;
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockReturnValue(
      new Promise<void>((resolve) => {
        finishDecode = resolve;
      }),
    );
    render(<HeroLogo />);

    expect(observe).not.toHaveBeenCalled();
    expect(createLogoScene).not.toHaveBeenCalled();
    await act(async () => finishDecode());
    act(() => vi.advanceTimersToNextFrame());
    expect(observe).not.toHaveBeenCalled();
    act(() => vi.advanceTimersToNextFrame());
    expect(observe).toHaveBeenCalledOnce();

    await act(async () => {
      intersect(false);
      await vi.dynamicImportSettled();
    });
    expect(createLogoScene).not.toHaveBeenCalled();

    await act(async () => {
      intersect(true);
      await vi.dynamicImportSettled();
    });
    expect(createLogoScene).toHaveBeenCalledOnce();
    expect(scene.draw).toHaveBeenCalled();

    act(() => {
      motion.matches = false;
      motion.dispatchEvent(new Event('change'));
    });
    expect(scene.dispose).toHaveBeenCalledOnce();
    const draws = scene.draw.mock.calls.length;
    act(() => vi.advanceTimersToNextFrame());
    expect(scene.draw).toHaveBeenCalledTimes(draws);
  });
});
