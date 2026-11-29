// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

const mocks = vi.hoisted(() => ({
  buildAnalyticsConfig: vi.fn(() => ({})),
  getServerFeatureFlagsValue: vi.fn(() => ({})),
  getServerGlobalConfig: vi.fn(async () => ({})),
  loadShareHtmlTemplate: vi.fn(async () => '<html><body>share-template</body></html>'),
  renderSpaHtml: vi.fn((template: string) => new Response(template, { status: 200 })),
  translation: vi.fn(async () => ({
    t: (key: string) => key,
  })),
}));

vi.mock('../../loadShareHtmlTemplate', () => ({
  loadShareHtmlTemplate: mocks.loadShareHtmlTemplate,
}));

vi.mock('@/config/featureFlags', () => ({
  getServerFeatureFlagsValue: mocks.getServerFeatureFlagsValue,
}));

vi.mock('@/server/globalConfig', () => ({
  getServerGlobalConfig: mocks.getServerGlobalConfig,
}));

vi.mock('@/libs/i18n/serverTranslation', () => ({
  translation: mocks.translation,
}));

vi.mock('@/libs/spaHtml', () => ({
  buildAnalyticsConfig: mocks.buildAnalyticsConfig,
  renderSpaHtml: mocks.renderSpaHtml,
}));

const originalDisableShareSpa = process.env.DISABLE_SHARE_SPA;

describe('/spa-share/[locale]/[[...path]] route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadShareHtmlTemplate.mockResolvedValue('<html><body>share-template</body></html>');
    delete process.env.DISABLE_SHARE_SPA;
  });

  afterEach(() => {
    if (originalDisableShareSpa === undefined) {
      delete process.env.DISABLE_SHARE_SPA;
    } else {
      process.env.DISABLE_SHARE_SPA = originalDisableShareSpa;
    }
  });

  it('returns 404 without loading shareHtmlTemplate when DISABLE_SHARE_SPA=1', async () => {
    process.env.DISABLE_SHARE_SPA = '1';

    const response = await GET(new Request('http://localhost/spa-share/en-US/share/t/topic-1'), {
      params: Promise.resolve({ locale: 'en-US', path: ['share', 't', 'topic-1'] }),
    });

    expect(response.status).toBe(404);
    expect(mocks.loadShareHtmlTemplate).not.toHaveBeenCalled();
    expect(mocks.getServerGlobalConfig).not.toHaveBeenCalled();
    expect(mocks.renderSpaHtml).not.toHaveBeenCalled();
  });

  it('renders shareHtmlTemplate with X-Robots-Tag when DISABLE_SHARE_SPA is unset', async () => {
    const response = await GET(new Request('http://localhost/spa-share/en-US/share/t/topic-1'), {
      params: Promise.resolve({ locale: 'en-US', path: ['share', 't', 'topic-1'] }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(mocks.loadShareHtmlTemplate).toHaveBeenCalledTimes(1);
    expect(mocks.renderSpaHtml).toHaveBeenCalledWith(
      '<html><body>share-template</body></html>',
      expect.objectContaining({
        seoMeta: expect.any(String),
        serverConfig: expect.objectContaining({ isMobile: false }),
      }),
    );
  });
});
