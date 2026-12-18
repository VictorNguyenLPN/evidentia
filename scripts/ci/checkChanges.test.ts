import { execFileSync } from 'node:child_process';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, it } from 'vitest';

import { readChangedPaths, selectChecks } from './checkChanges';

it('includes both commits of a push and both sides of renames and preserves surviving tests', async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'evidentia-ci-range-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  try {
    git('init', '-q');
    git('config', 'user.email', 'ci@example.invalid');
    git('config', 'user.name', 'CI');
    await writeFile(path.join(cwd, 'old.ts'), 'export const old = true;');
    await writeFile(path.join(cwd, 'deleted.ts'), 'export const removed = true;');
    git('add', '.');
    git('commit', '-qm', 'base');
    const base = git('rev-parse', 'HEAD');
    await writeFile(path.join(cwd, 'first.ts'), 'export const value = 1;');
    git('add', '.');
    git('commit', '-qm', 'first');
    await rename(path.join(cwd, 'old.ts'), path.join(cwd, 'new.ts'));
    await rm(path.join(cwd, 'deleted.ts'));
    git('add', '-A');
    git('commit', '-qm', 'second');
    const changed = readChangedPaths(base, cwd);
    expect(changed).toEqual(['deleted.ts', 'first.ts', 'new.ts', 'old.ts']);
    expect(
      selectChecks(changed, (file) => ['deleted.test.ts', 'first.ts', 'new.ts'].includes(file)),
    ).toEqual({ build: false, files: ['deleted.test.ts', 'first.ts', 'new.ts'] });
  } finally {
    await rm(cwd, { force: true, recursive: true });
  }
});

it('selects smoke on relevant paths and falls back to a build and smoke with an unknown base', () => {
  const coverage = 'apps/server/src/routers/lambda/__tests__/apiKeyScopeCoverage.test.ts';
  expect(selectChecks(['apps/server/src/routers/lambda/index.ts'], () => true).files).toContain(
    coverage,
  );
  expect(selectChecks(undefined, () => true)).toMatchObject({
    build: true,
    files: expect.arrayContaining([coverage]),
  });
  expect(selectChecks(['docs/development/plan.md'], () => true).build).toBe(false);
  expect(selectChecks(['pnpm-workspace.yaml'], () => true).files).toContain(
    'src/features/Conversation/Markdown/autolink.test.ts',
  );
});
