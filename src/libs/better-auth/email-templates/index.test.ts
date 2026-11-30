import type * as BusinessConst from '@lobechat/business-const';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getChangeEmailVerificationTemplate,
  getMagicLinkEmailTemplate,
  getResetPasswordEmailTemplate,
  getVerificationEmailTemplate,
  getVerificationOTPEmailTemplate,
  getWorkspaceInviteEmailTemplate,
  getWorkspaceMemberRemovedEmailTemplate,
} from './index';

const templates = [
  getChangeEmailVerificationTemplate({
    expiresInSeconds: 3600,
    url: 'https://example.com/change-email',
  }),
  getMagicLinkEmailTemplate({
    expiresInSeconds: 600,
    url: 'https://example.com/sign-in',
  }),
  getResetPasswordEmailTemplate({ url: 'https://example.com/reset-password' }),
  getVerificationEmailTemplate({
    expiresInSeconds: 3600,
    url: 'https://example.com/verify-email',
  }),
  getVerificationOTPEmailTemplate({ expiresInSeconds: 600, otp: '123456' }),
  getWorkspaceInviteEmailTemplate({
    expiresInDays: 7,
    role: 'member',
    url: 'https://example.com/invite',
    workspaceName: 'Example Workspace',
  }),
  getWorkspaceMemberRemovedEmailTemplate({
    reason: 'removed_by_owner',
    workspaceName: 'Example Workspace',
  }),
];

describe('email templates', () => {
  afterEach(() => {
    vi.doUnmock('@lobechat/business-const');
    vi.resetModules();
  });

  it.each(templates)('omits empty support email and Discord links by default', (template) => {
    expect(template.html).not.toContain('href="mailto:"');
    expect(template.html).not.toContain('https://discord.gg/');
    expect(template.text).not.toContain('https://discord.gg/');
  });

  it('includes support email and Discord links in HTML and plain text when configured', async () => {
    vi.resetModules();
    vi.doMock('@lobechat/business-const', async (importOriginal) => ({
      ...(await importOriginal<typeof BusinessConst>()),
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
    }));
    await import('@lobechat/business-const');
    const T = await import('./index');

    const rendered = T.getVerificationEmailTemplate({
      expiresInSeconds: 3600,
      url: 'https://example.com/verify-email',
    });

    expect(rendered.html).toContain('href="mailto:support@example.com"');
    expect(rendered.html).toContain('https://discord.gg/example');
    expect(rendered.text).toContain('support@example.com');
    expect(rendered.text).toContain('https://discord.gg/example');
  });
});

describe('email templates under custom branding', () => {
  afterEach(() => {
    vi.doUnmock('@lobechat/business-const');
    vi.resetModules();
  });

  // These templates never pass through i18next, so the locale brand
  // post-processor can't reach them — every brand mention has to come from the
  // slot. Render each one under a renamed brand and require no upstream name
  // anywhere in what is mailed.
  it('mail no upstream brand name in the subject, HTML or plain text', async () => {
    vi.resetModules();
    vi.doMock('@lobechat/business-const', async (importOriginal) => ({
      ...(await importOriginal<typeof BusinessConst>()),
      BRANDING_NAME: 'Acme',
      COPYRIGHT_FULL: '© Acme Inc. All rights reserved.',
      ORG_NAME: 'Acme Inc',
    }));
    // Under vitest 5 a `doMock` only lands once the test file itself imports
    // something, so pull the mocked module in before the templates.
    await import('@lobechat/business-const');
    const T = await import('./index');

    const rendered = [
      T.getChangeEmailVerificationTemplate({ expiresInSeconds: 3600, url: 'https://x.test' }),
      T.getMagicLinkEmailTemplate({ expiresInSeconds: 600, url: 'https://x.test' }),
      T.getResetPasswordEmailTemplate({ url: 'https://x.test' }),
      T.getVerificationEmailTemplate({ expiresInSeconds: 3600, url: 'https://x.test' }),
      T.getVerificationOTPEmailTemplate({ expiresInSeconds: 600, otp: '123456' }),
      T.getWorkspaceInviteEmailTemplate({
        expiresInDays: 7,
        role: 'member',
        url: 'https://x.test',
        workspaceName: 'WS',
      }),
      T.getWorkspaceMemberRemovedEmailTemplate({ reason: 'removed_by_owner', workspaceName: 'WS' }),
    ];

    for (const { html, subject, text } of rendered) {
      for (const part of [html, subject, text]) {
        expect(part).not.toMatch(/LobeHub|LobeChat|Lobe AI/);
      }
      expect(html).toContain('Acme');
    }
  });
});
