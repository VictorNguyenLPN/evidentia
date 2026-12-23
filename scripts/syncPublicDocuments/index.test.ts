// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { assertDatabaseAllowed, runOfflineDryRun } from './index';

describe('syncPublicDocuments CLI guards', () => {
  it('validates crawler export JSON offline in dry-run mode', () => {
    const raw = JSON.parse(
      readFileSync(
        path.join(
          process.cwd(),
          'apps',
          'server',
          'src',
          'services',
          'admin',
          'publicLawCrawler',
          '__fixtures__',
          'vbpl-luat-20-2023-qh15.crawler-export.json',
        ),
        'utf8',
      ),
    ) as unknown;

    const preview = runOfflineDryRun(raw, 'fixture.json');
    expect(preview.dryRun).toBe(true);
    expect(preview.offline).toBe(true);
    expect(preview.summary.newCount).toBe(1);
    expect(preview.summary.invalidCount).toBe(0);
    expect(preview.candidates[0].targetDocumentId).toBe('vbpl-165913');
  });

  it('blocks non-local or production database targets unless --allow-remote is passed', () => {
    expect(() =>
      assertDatabaseAllowed('postgresql://u:p@localhost:5432/lobechat', { nodeEnv: 'development' }),
    ).not.toThrow();
    expect(() =>
      assertDatabaseAllowed('postgresql://u:p@127.0.0.1:5432/lobechat', { nodeEnv: 'test' }),
    ).not.toThrow();
    expect(() =>
      assertDatabaseAllowed('postgresql://u:p@db.prod.example:5432/lobechat', {
        nodeEnv: 'development',
      }),
    ).toThrow();
    expect(() =>
      assertDatabaseAllowed('postgresql://u:p@localhost:5432/lobechat', { nodeEnv: 'production' }),
    ).toThrow();
    expect(() =>
      assertDatabaseAllowed('postgresql://u:p@db.prod.example:5432/lobechat', {
        allowRemote: true,
        nodeEnv: 'production',
      }),
    ).not.toThrow();
  });
});
