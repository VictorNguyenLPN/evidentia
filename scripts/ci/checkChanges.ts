import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import path from 'node:path';

import { relatedTestCandidates } from '../../.agents/scripts/check/routing';

const apiPolicyTests = [
  'apps/server/src/routers/lambda/__tests__/apiKeyScopeCoverage.test.ts',
  'packages/trpc/src/lambda/middleware/apiKeyScope.test.ts',
];
const legalSmokeTests = [
  'apps/server/src/routers/lambda/fileShare.test.ts',
  'apps/server/src/routers/lambda/legalDocument.test.ts',
  'apps/server/src/services/publicLaw/chatContext.test.ts',
  'packages/database/src/models/__tests__/legalDocumentEvaluation.test.ts',
  'src/const/legalPolicy.test.ts',
];

export const selectChecks = (changed: string[] | undefined, exists: (file: string) => boolean) => {
  const authorization =
    !changed ||
    changed.some((file) =>
      /^(apps\/server\/src\/routers\/|packages\/trpc\/|packages\/const\/src\/apiKeyScope\.|\.github\/workflows\/ci\.yml)/.test(
        file,
      ),
    );
  const legal =
    !changed ||
    changed.some((file) =>
      /(?:publicLaw|legalDocument|SharedLegal|\/ChatInput\/|fileShare|legalPolicy|\/middleware\/auth\/)/.test(
        file,
      ),
    );
  const markdown =
    !changed ||
    changed.some((file) =>
      /^(?:package\.json$|pnpm-workspace\.yaml$|patches\/micromark)/.test(file),
    );
  const build =
    !changed ||
    changed.some((file) =>
      /^(?:\.github\/workflows\/ci\.yml$|Dockerfile$|\.(?:dockerignore|npmrc)$|(?:package\.json|pnpm-.*|next\.config\.ts|vite\.config\.ts)$|src\/(?:app|spa)\/|scripts\/(?:buildFileParseWorker|copySpaBuild|generateSpaTemplates))/.test(
        file,
      ),
    );
  const files = [
    ...(changed ?? []).flatMap((file) => (exists(file) ? [file] : relatedTestCandidates(file))),
    ...(authorization ? apiPolicyTests : []),
    ...(legal ? legalSmokeTests : []),
    ...(markdown ? ['src/features/Conversation/Markdown/autolink.test.ts'] : []),
  ];
  return { build, files: [...new Set(files.filter(exists))] };
};

export const readChangedPaths = (base: string | undefined, cwd: string) => {
  if (!base || !/^[\da-f]{40}$/i.test(base) || /^0+$/.test(base)) return;
  try {
    // Treat renames as a removal and an addition so both owners are checked.
    return execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--'], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 ** 2,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
      .split('\0')
      .filter(Boolean);
  } catch {
    return undefined;
  }
};

if (import.meta.main) {
  const cwd = process.cwd();
  const changed = readChangedPaths(process.env.CI_CHANGE_BASE, cwd);
  if (!changed)
    console.log('No comparison base available. Running fixed smoke tests and Web build.');
  const checks = selectChecks(changed, (file) => existsSync(path.join(cwd, file)));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `build=${checks.build}\n`);
  }
  if (checks.files.length) {
    const result = spawnSync(
      'bun',
      ['run', 'check', '--test', ...checks.files.map((file) => `./${file}`)],
      {
        stdio: 'inherit',
      },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
}
