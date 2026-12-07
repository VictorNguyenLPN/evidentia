import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { copySpaBuild, spaPublicDirNames } from './copySpaBuildCore';

const testRoots: string[] = [];

afterEach(() => {
  for (const root of testRoots.splice(0)) rmSync(root, { force: true, recursive: true });
});

describe('copySpaBuild', () => {
  it('publishes on-demand chunk directories required by the production SPA', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'copy-spa-build-'));
    testRoots.push(root);

    for (const dir of ['assets', 'devtools', 'i18n', 'model-bank', 'shiki', 'vendor']) {
      const sourceDir = path.join(root, 'dist/desktop', dir);
      mkdirSync(sourceDir, { recursive: true });
      writeFileSync(path.join(sourceDir, `${dir}.js`), `export default '${dir}';`);
    }

    copySpaBuild(root);

    for (const dir of ['assets', 'devtools', 'i18n', 'model-bank', 'shiki', 'vendor']) {
      expect(existsSync(path.join(root, 'public/_spa', dir, `${dir}.js`))).toBe(true);
    }
  });

  // `new Worker` only accepts a same-origin script, so these are requested from the
  // page's own origin rather than the asset host — which means they have to reach
  // `public/`, and at its root, because that is the path the build emits.
  it('publishes workers to the public root, outside the per-variant directories', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'copy-spa-build-workers-'));
    testRoots.push(root);

    for (const variant of ['desktop', 'auth']) {
      const sourceDir = path.join(root, `dist/${variant}/app-workers`);
      mkdirSync(sourceDir, { recursive: true });
      writeFileSync(path.join(sourceDir, 'worker-abc.js'), 'self.onmessage = () => {};');
    }

    copySpaBuild(root);

    expect(existsSync(path.join(root, 'public/app-workers/worker-abc.js'))).toBe(true);
    expect(existsSync(path.join(root, 'public/_spa/app-workers'))).toBe(false);
    expect(existsSync(path.join(root, 'public/_spa-auth/app-workers'))).toBe(false);
  });

  it('publishes public favicons when dist contains only compiled chunks', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'copy-spa-public-icons-'));
    testRoots.push(root);
    mkdirSync(path.join(root, 'public'), { recursive: true });
    writeFileSync(path.join(root, 'public/favicon.ico'), 'icon');
    writeFileSync(path.join(root, 'public/apple-touch-icon.png'), 'touch');
    writeFileSync(path.join(root, 'public/unrelated.txt'), 'keep at root');
    for (const variant of ['desktop', 'auth']) {
      mkdirSync(path.join(root, 'dist', variant, 'assets'), { recursive: true });
      writeFileSync(path.join(root, 'dist', variant, 'assets/main.js'), 'export {};');
    }

    copySpaBuild(root);

    for (const variant of ['_spa', '_spa-auth']) {
      expect(readFileSync(path.join(root, 'public', variant, 'favicon.ico'), 'utf8')).toBe('icon');
      expect(readFileSync(path.join(root, 'public', variant, 'apple-touch-icon.png'), 'utf8')).toBe(
        'touch',
      );
      expect(existsSync(path.join(root, 'public', variant, 'unrelated.txt'))).toBe(false);
    }
  });

  it('does not let stale mobile assets overwrite the Web build', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'copy-spa-stale-mobile-'));
    testRoots.push(root);
    mkdirSync(path.join(root, 'dist/mobile/assets'), { recursive: true });
    writeFileSync(path.join(root, 'dist/mobile/assets/old-mobile.js'), 'upstream');
    copySpaBuild(root);
    expect(existsSync(path.join(root, 'public/_spa/assets/old-mobile.js'))).toBe(false);
  });

  it('runs through the production Node entrypoint', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'copy-spa-build-entry-'));
    testRoots.push(root);

    const sourceDir = path.join(root, 'dist/desktop/model-bank');
    mkdirSync(sourceDir, { recursive: true });
    writeFileSync(path.join(sourceDir, 'catalog.js'), 'export default [];');

    execFileSync(process.execPath, [path.resolve(import.meta.dirname, 'copySpaBuild.mts'), root], {
      cwd: tmpdir(),
      stdio: 'pipe',
    });

    expect(existsSync(path.join(root, 'public/_spa/model-bank/catalog.js'))).toBe(true);
  });

  it('derives a public dir name for every copy target', () => {
    expect(spaPublicDirNames.sort()).toEqual(['_spa', '_spa-auth']);
    for (const name of spaPublicDirNames) {
      expect(name).toMatch(/^_spa/);
    }
  });
});
