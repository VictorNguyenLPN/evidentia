// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { optimizeDeps, resolveConfig } from 'vite';
import { expect, it } from 'vitest';

import { pnpmInstallCacheKey } from './pnpmInstallCacheKey';

it('rebuilds Vite’s optimized dependencies after a pnpm install without a lockfile', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'vite-pnpm-cache-'));
  const dependencyDir = path.join(root, 'node_modules/fixture-dependency');
  const entry = path.join(dependencyDir, 'index.js');
  const manifest = path.join(root, 'node_modules/.modules.yaml');
  const optimize = async () => {
    const config = await resolveConfig(
      {
        cacheDir: path.join(root, '.vite'),
        configFile: false,
        logLevel: 'silent',
        optimizeDeps: { entries: [], include: ['fixture-dependency'], noDiscovery: true },
        plugins: [pnpmInstallCacheKey(root)],
        root,
      },
      'serve',
    );
    return optimizeDeps(config);
  };

  try {
    await mkdir(dependencyDir, { recursive: true });
    await writeFile(path.join(dependencyDir, 'package.json'), '{"type":"module"}');
    await writeFile(manifest, '');
    await writeFile(entry, 'export const version = "before-install";');
    const initial = await optimize();
    expect((await optimize()).browserHash).toBe(initial.browserHash);

    await writeFile(entry, 'export const version = "after-install";');
    await utimes(manifest, 1, 1);
    const updated = await optimize();

    expect(updated.browserHash).not.toBe(initial.browserHash);
    expect(await readFile(updated.optimized['fixture-dependency'].file, 'utf8')).toContain(
      'after-install',
    );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
