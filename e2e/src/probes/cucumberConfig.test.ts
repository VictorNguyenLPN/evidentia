import { glob } from 'node:fs/promises';

import { loadConfiguration } from '@cucumber/cucumber/api';
import { describe, expect, it } from 'vitest';

describe('Cucumber support discovery', () => {
  it('loads runtime support and steps without importing Vitest test files', async () => {
    const { runConfiguration } = await loadConfiguration({ file: 'cucumber.config.js' });
    const paths: string[] = [];
    for await (const path of glob(runConfiguration.support.requirePaths ?? [])) paths.push(path);

    expect(paths.some((path) => path.endsWith('/support/seedTestUser.ts'))).toBe(true);
    expect(paths.some((path) => path.endsWith('/steps/hooks.ts'))).toBe(true);
    expect(paths.filter((path) => path.endsWith('.test.ts'))).toEqual([]);
  });
});
