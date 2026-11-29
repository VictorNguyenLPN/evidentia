// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

const mocks = vi.hoisted(() => ({
  buildAnalyticsConfig: vi.fn(() => ({})),
  getServerFeatureFlagsValue: vi.fn(() => ({})),
  getServerGlobalConfig: vi.fn(async () => ({})),
  loadWorkbenchHtmlTemplate: vi.fn(async () => '<html><body>workbench-template</body></html>'),
  renderSpaHtml: vi.fn((template: string) => new Response(template, { status: 200 })),
}));

vi.mock('../../loadWorkbenchHtmlTemplate', () => ({
  loadWorkbenchHtmlTemplate: mocks.loadWorkbenchHtmlTemplate,
}));

vi.mock('@/config/featureFlags', () => ({
  getServerFeatureFlagsValue: mocks.getServerFeatureFlagsValue,
}));

vi.mock('@/server/globalConfig', () => ({
  getServerGlobalConfig: mocks.getServerGlobalConfig,
}));

vi.mock('@/libs/spaHtml', () => ({
  buildAnalyticsConfig: mocks.buildAnalyticsConfig,
  renderSpaHtml: mocks.renderSpaHtml,
}));

const originalDisableWorkbenchSpa = process.env.DISABLE_WORKBENCH_SPA;

describe('/spa-workbench/[locale]/[[...path]] route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadWorkbenchHtmlTemplate.mockResolvedValue(
      '<html><body>workbench-template</body></html>',
    );
    delete process.env.DISABLE_WORKBENCH_SPA;
  });

  afterEach(() => {
    if (originalDisableWorkbenchSpa === undefined) {
      delete process.env.DISABLE_WORKBENCH_SPA;
    } else {
      process.env.DISABLE_WORKBENCH_SPA = originalDisableWorkbenchSpa;
    }
  });

  it('returns 404 without loading workbenchHtmlTemplate when DISABLE_WORKBENCH_SPA=1', async () => {
    process.env.DISABLE_WORKBENCH_SPA = '1';

    const response = await GET(new Request('http://localhost/spa-workbench/en-US/verify/run-1'), {
      params: Promise.resolve({ locale: 'en-US', path: ['verify', 'run-1'] }),
    });

    expect(response.status).toBe(404);
    expect(mocks.loadWorkbenchHtmlTemplate).not.toHaveBeenCalled();
    expect(mocks.getServerGlobalConfig).not.toHaveBeenCalled();
    expect(mocks.renderSpaHtml).not.toHaveBeenCalled();
  });

  it('renders workbenchHtmlTemplate when DISABLE_WORKBENCH_SPA is unset', async () => {
    const response = await GET(new Request('http://localhost/spa-workbench/en-US/verify/run-1'), {
      params: Promise.resolve({ locale: 'en-US', path: ['verify', 'run-1'] }),
    });

    expect(response.status).toBe(200);
    expect(mocks.loadWorkbenchHtmlTemplate).toHaveBeenCalledTimes(1);
    expect(mocks.renderSpaHtml).toHaveBeenCalledWith(
      '<html><body>workbench-template</body></html>',
      expect.objectContaining({
        seoMeta: expect.any(String),
        serverConfig: expect.objectContaining({ isMobile: true }),
      }),
    );
  });
});
