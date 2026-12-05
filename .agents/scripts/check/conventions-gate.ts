/// <reference types="node" />

/**
 * Standalone entry of the new-file convention gate:
 * `conventions-gate.ts --staged` (pre-commit, base `HEAD`) or
 * `conventions-gate.ts --base <ref>` (CI/branch, base = `<ref>`).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkConventions } from './conventions';
import { git } from './exec';
import { setConfig } from './paths';
import { evidentiaPipelines } from './pipelines';

const USAGE = 'Usage: conventions-gate.ts --staged | --base <ref>';

const runConventionsGate = async () => {
  const args = process.argv.slice(2);
  const staged = args.includes('--staged');
  const baseArg = args.indexOf('--base');
  const baseRef = staged ? 'HEAD' : baseArg === -1 ? undefined : args[baseArg + 1];
  if (!baseRef || baseRef.startsWith('--')) {
    console.error(USAGE);
    process.exit(2);
  }

  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
  setConfig({ repos: [{ baseRef, dir: '', pipelines: evidentiaPipelines }], rootDir });

  const files = staged
    ? await git(['diff', '--cached', '--name-only', '--diff-filter=d'])
    : await git(['diff', '--name-only', '--diff-filter=d', `${baseRef}...HEAD`]);
  const errors = await checkConventions(files);

  const annotate = process.env.GITHUB_ACTIONS === 'true';
  for (const message of errors) console.log(annotate ? `::error::${message}` : `✗ ${message}`);

  if (errors.length > 0) process.exit(1);
  console.log(`✓ conventions: ${files.length} changed files within rules`);
};

runConventionsGate().catch((error) => {
  console.error(`✗ conventions gate crashed: ${error?.stack ?? error}`);
  process.exit(2);
});
