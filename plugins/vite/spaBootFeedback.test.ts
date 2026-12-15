import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';

import { spaBootFeedback } from './spaBootFeedback';

const hook = spaBootFeedback(path.resolve('index.html')).transformIndexHtml;
if (!hook || typeof hook === 'function') throw new Error('Expected an ordered HTML hook');

const renderEntry = async (filename: string) => {
  const html = await readFile(filename, 'utf8');
  const result = await hook.handler(html, { filename, path: '/' });
  if (!result || typeof result !== 'object' || !('html' in result)) {
    throw new Error('Expected the SPA HTML to include startup feedback');
  }
  return parseHTML(result.html).document;
};

describe('SPA startup feedback', () => {
  it('uses the same startup screen in Admin and Web', async () => {
    const web = parseHTML(await readFile('index.html', 'utf8')).document;
    const admin = await renderEntry('apps/admin/index.html');

    expect(admin.querySelector('#loading-screen')?.outerHTML).toBe(
      web.querySelector('#loading-screen')?.outerHTML,
    );
    expect(admin.querySelector('#loading-brand [aria-label="Evidentia"]')).not.toBeNull();
    expect(admin.querySelector('head style')?.textContent).toContain(
      '@keyframes loading-brand-draw',
    );
    expect(admin.querySelector('#loading-screen button')).toBeNull();
  });

  it('renders a loading state and reload control before the sign-in page starts', async () => {
    const document = await renderEntry('index.auth.html');

    expect(document.querySelector('#root [role="status"]')?.textContent).toBe('Loading…');
    expect(document.querySelector('#root button')?.textContent).toBe('Reload');
  });

  it('leaves the main Web loading screen in place', async () => {
    const html = await readFile('index.html', 'utf8');
    expect(await hook.handler(html, { filename: 'index.html', path: '/' })).toBeUndefined();
  });
});
