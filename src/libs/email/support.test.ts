import type * as BusinessConst from '@lobechat/business-const';
import { afterEach, describe, expect, it, vi } from 'vitest';

const loadSupport = async (branding?: Partial<typeof BusinessConst>) => {
  vi.resetModules();
  if (branding) {
    vi.doMock('@lobechat/business-const', async (importOriginal) => ({
      ...(await importOriginal<typeof BusinessConst>()),
      ...branding,
    }));
    await import('@lobechat/business-const');
  }
  return import('./support');
};

afterEach(() => {
  vi.doUnmock('@lobechat/business-const');
  vi.resetModules();
});

describe('email support helpers', () => {
  it('omits support and Discord links when branding contact fields are empty', async () => {
    const { EMAIL_SUPPORT_ADDRESS, getEmailSupportHtml, getEmailSupportText } = await loadSupport({
      BRANDING_EMAIL: {
        business: '',
        replyTo: undefined,
        support: '',
      },
      SOCIAL_URL: {
        discord: '',
        github: '',
        medium: '',
        x: '',
        youtube: '',
      },
    });

    expect(EMAIL_SUPPORT_ADDRESS).toBe('');
    expect(getEmailSupportHtml()).toBe('');
    expect(getEmailSupportText()).toBe('');
  });

  it('renders actionable support links when configured and escapes localized labels', async () => {
    const { EMAIL_SUPPORT_ADDRESS, getEmailSupportHtml, getEmailSupportText } = await loadSupport({
      BRANDING_EMAIL: {
        business: 'hello@example.com',
        replyTo: undefined,
        support: 'support@example.com',
      },
      SOCIAL_URL: {
        discord: 'https://discord.gg/example',
        github: '',
        medium: '',
        x: '',
        youtube: '',
      },
    });

    const html = getEmailSupportHtml();
    const text = getEmailSupportText();

    expect(EMAIL_SUPPORT_ADDRESS).toBe('support@example.com');
    expect(html).toContain('href="mailto:support@example.com"');
    expect(html).toContain('https://discord.gg/example');
    expect(text).toContain('support@example.com');
    expect(text).toContain('https://discord.gg/example');

    const escapedHtml = getEmailSupportHtml({
      contactSupport: '<script>alert("support")</script>',
      joinDiscord: '<strong>Discord</strong>',
    });

    expect(escapedHtml).not.toContain('<script>');
    expect(escapedHtml).not.toContain('<strong>');
    expect(escapedHtml).toContain('&lt;script&gt;');
    expect(escapedHtml).toContain('&lt;strong&gt;');
  });
});
