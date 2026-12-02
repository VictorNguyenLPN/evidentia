import path from 'node:path';

import { createBaseLocator } from './base';
import { run } from './exec';
import { mountDir } from './paths';

export interface BasePathStatus {
  baseRef: string;
  exists: boolean;
}

export type InspectBasePath = (file: string) => Promise<BasePathStatus | undefined>;

const SCOPED_ROOT_PATTERN = /^(?:src|apps|packages)\//;

/** Generated files, ambient declarations, and default locale tables are exempt. */
const EXEMPT_PATTERN =
  /\.d\.[cm]?ts$|\.gen\.[cm]?[jt]sx?$|(?:^|\/)generated\/|(?:^|\/)locales\/(?:src\/)?default\//;

const DISALLOWED_SHARED_FILENAMES: Record<string, string> = {
  'const.ts': 'constants.ts',
  'const.tsx': 'constants.tsx',
  'helpers.ts': 'utils.ts',
  'helpers.tsx': 'utils.tsx',
  'styles.ts': 'style.ts',
  'styles.tsx': 'style.tsx',
  'type.ts': 'types.ts',
  'type.tsx': 'types.tsx',
};

const HELPERS_DIR_PATTERN = /(?:^|\/)helpers\//;
const ROUTES_FEATURES_PATTERN = /^src\/routes\/.*\/features\//;

/** Return all layout/naming convention violations for a single repo-relative path. */
export const findConventionViolations = (file: string): string[] => {
  const normalized = file.replaceAll('\\', '/');
  if (!SCOPED_ROOT_PATTERN.test(normalized) || EXEMPT_PATTERN.test(normalized)) return [];

  const violations: string[] = [];
  const base = path.posix.basename(normalized);
  const replacement = Object.hasOwn(DISALLOWED_SHARED_FILENAMES, base)
    ? DISALLOWED_SHARED_FILENAMES[base]
    : undefined;
  if (replacement) {
    violations.push(
      `${normalized}: disallowed shared filename "${base}"; use "${replacement}" instead (.agents/skills/source-layout/SKILL.md §1).`,
    );
  }

  if (HELPERS_DIR_PATTERN.test(normalized)) {
    violations.push(
      `${normalized}: disallowed "helpers/" directory; name by domain or use "utils/" (or "testUtils.ts" for test helpers) (.agents/skills/source-layout/SKILL.md §4).`,
    );
  }

  if (ROUTES_FEATURES_PATTERN.test(normalized)) {
    violations.push(
      `${normalized}: disallowed "features/" directory inside src/routes/; place domain UI and logic under src/features/<FeatureName>/ (.agents/skills/spa-routes/SKILL.md §1).`,
    );
  }

  return violations;
};

const createBasePathInspector = (): InspectBasePath => {
  const locate = createBaseLocator();

  return async (file) => {
    const base = await locate(file);
    if (!base) return;

    // Inspect `base.subPath` rather than `base.basePath` so renaming a clean legacy file
    // into a violating path still fails because the violating path itself is new.
    const result = await run(
      'git',
      ['cat-file', '-e', `${base.baseCommit}:${base.subPath}`],
      mountDir(base.mount),
    );

    return {
      baseRef: base.baseRef,
      exists: result.code === 0,
    };
  };
};

/**
 * Enforce repo naming and layout conventions on newly introduced paths without
 * failing edits to pre-existing legacy paths.
 */
export const checkConventions = async (
  files: string[],
  inspectBasePath: InspectBasePath = createBasePathInspector(),
): Promise<string[]> => {
  const candidates = [...new Set(files)]
    .map((file) => ({ file, violations: findConventionViolations(file) }))
    .filter(({ violations }) => violations.length > 0);

  if (candidates.length === 0) return [];

  const statuses = await Promise.all(candidates.map(({ file }) => inspectBasePath(file)));

  return candidates.flatMap(({ violations }, index) => {
    const status = statuses[index];
    if (!status || status.exists) return [];

    return violations.map((violation) => `${violation} (new relative to ${status.baseRef})`);
  });
};
