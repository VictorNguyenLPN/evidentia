import { statSync } from 'node:fs';
import path from 'node:path';

import type { Plugin } from 'vite';

export const pnpmInstallCacheKey = (root: string): Plugin => {
  const manifest = statSync(path.join(root, 'node_modules/.modules.yaml'), {
    throwIfNoEntry: false,
  });

  // Vite hashes plugin names. This workspace disables pnpm's lockfile, so use
  // the install manifest's timestamp to invalidate pre-bundled dependencies.
  return { apply: 'serve', name: `pnpm-install-cache-key:${manifest?.mtimeMs ?? ''}` };
};
