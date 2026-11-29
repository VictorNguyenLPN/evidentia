/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isDesktop: false,
  registerBuiltinToolSurfaces: vi.fn(),
  registerCoreBuiltinToolSurfaces: vi.fn(),
}));

vi.mock('@/const/version', () => ({
  get isDesktop() {
    return mocks.isDesktop;
  },
}));

vi.mock('@lobechat/builtin-tools/register', () => ({
  registerBuiltinToolSurfaces: mocks.registerBuiltinToolSurfaces,
}));

vi.mock('@lobechat/builtin-tools/registerCore', () => ({
  registerCoreBuiltinToolSurfaces: mocks.registerCoreBuiltinToolSurfaces,
}));

describe('ensureBuiltinToolSurfaces', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.isDesktop = false;
    delete window.__SERVER_CONFIG__;
  });

  afterEach(() => {
    delete window.__SERVER_CONFIG__;
  });

  it('loads the full builtin tool surface registry by default', async () => {
    const { ensureBuiltinToolSurfaces } = await import('./toolSurfaces');

    await ensureBuiltinToolSurfaces();

    expect(mocks.registerBuiltinToolSurfaces).toHaveBeenCalledTimes(1);
    expect(mocks.registerCoreBuiltinToolSurfaces).not.toHaveBeenCalled();
  });

  it('loads only core builtin tool surfaces in slim Evidentia web mode', async () => {
    window.__SERVER_CONFIG__ = {
      analyticsConfig: {},
      clientEnv: {},
      config: {} as any,
      featureFlags: {
        ai_image: false,
        artboard: false,
        channel: false,
        dashboard: false,
      },
      isMobile: false,
    };

    const { ensureBuiltinToolSurfaces } = await import('./toolSurfaces');

    await ensureBuiltinToolSurfaces();

    expect(mocks.registerCoreBuiltinToolSurfaces).toHaveBeenCalledTimes(1);
    expect(mocks.registerBuiltinToolSurfaces).not.toHaveBeenCalled();
  });
});
