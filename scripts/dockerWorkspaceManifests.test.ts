import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const dockerfile = readFileSync(path.resolve(import.meta.dirname, '../Dockerfile'), 'utf8');
const dockerignore = readFileSync(path.resolve(import.meta.dirname, '../.dockerignore'), 'utf8');

describe('Docker workspace manifests', () => {
  it('excludes host installs in workspace packages from the build context', () => {
    expect(dockerignore.split(/\r?\n/)).toContain('**/node_modules');
  });

  it.each(['apps/auth', 'apps/server', 'e2e'])(
    'copies the %s manifest before pnpm i',
    (workspace) => {
      const copyIdx = dockerfile.indexOf(`COPY ${workspace}/package.json`);
      const installIdx = dockerfile.indexOf('\n    pnpm i');

      expect(copyIdx).toBeGreaterThan(-1);
      expect(installIdx).toBeGreaterThan(-1);
      expect(copyIdx).toBeLessThan(installIdx);
    },
  );
});
