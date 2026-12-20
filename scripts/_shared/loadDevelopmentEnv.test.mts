import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, it } from 'vitest';

import { loadDevelopmentEnv } from './loadDevelopmentEnv.mts';

it('keeps an explicit database target and layers defaults when no target was supplied', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'evidentia-development-env-'));
  try {
    await writeFile(path.join(directory, '.env'), 'DB_NAME=base\n');
    await writeFile(path.join(directory, '.env.development'), 'DB_NAME=development\n');
    await writeFile(
      path.join(directory, '.env.development.local'),
      'DB_NAME=local\nDATABASE_URL=postgres://localhost/${DB_NAME}\n',
    );
    const explicit = { DATABASE_URL: 'postgres://localhost/scratch' };
    const defaults: NodeJS.ProcessEnv = {};
    loadDevelopmentEnv(explicit, directory);
    loadDevelopmentEnv(defaults, directory);
    expect(explicit.DATABASE_URL).toBe('postgres://localhost/scratch');
    expect(defaults.DATABASE_URL).toBe('postgres://localhost/local');
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});
