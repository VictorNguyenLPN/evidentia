import path from 'node:path';

import { createBaseLocator } from './base';
import { run } from './exec';
import { mountDir } from './paths';

export type ConventionRuleId = 'disallowed-shared-filename' | 'helpers-dir' | 'routes-features-dir';

export interface ConventionViolation {
  message: string;
  rule: ConventionRuleId;
}

export interface BasePathStatus {
  /** Pre-rename repo-relative path at the merge base when the file existed there, else `null`. */
  basePath: string | null;
  baseRef: string;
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

/** Return structured layout/naming convention violations for a single repo-relative path. */
export const findConventionRuleViolations = (file: string): ConventionViolation[] => {
  const normalized = file.replaceAll('\\', '/');
  if (!SCOPED_ROOT_PATTERN.test(normalized) || EXEMPT_PATTERN.test(normalized)) return [];

  const violations: ConventionViolation[] = [];
  const base = path.posix.basename(normalized);
  const replacement = Object.hasOwn(DISALLOWED_SHARED_FILENAMES, base)
    ? DISALLOWED_SHARED_FILENAMES[base]
    : undefined;
  if (replacement) {
    violations.push({
      message: `${normalized}: disallowed shared filename "${base}"; use "${replacement}" instead (.agents/skills/source-layout/SKILL.md §1).`,
      rule: 'disallowed-shared-filename',
    });
  }

  if (HELPERS_DIR_PATTERN.test(normalized)) {
    violations.push({
      message: `${normalized}: disallowed "helpers/" directory; name by domain or use "utils/" (or "testUtils.ts" for test helpers) (.agents/skills/source-layout/SKILL.md §4).`,
      rule: 'helpers-dir',
    });
  }

  if (ROUTES_FEATURES_PATTERN.test(normalized)) {
    violations.push({
      message: `${normalized}: disallowed "features/" directory inside src/routes/; place domain UI and logic under src/features/<FeatureName>/ (.agents/skills/spa-routes/SKILL.md §1).`,
      rule: 'routes-features-dir',
    });
  }

  return violations;
};

/** Return all layout/naming convention violation messages for a single repo-relative path. */
export const findConventionViolations = (file: string): string[] =>
  findConventionRuleViolations(file).map((violation) => violation.message);

const createBasePathInspector = (): InspectBasePath => {
  const locate = createBaseLocator();

  return async (file) => {
    const base = await locate(file);
    if (!base) return;

    const result = await run(
      'git',
      ['cat-file', '-e', `${base.baseCommit}:${base.basePath}`],
      mountDir(base.mount),
    );
    const baseFullPath = base.mount.dir ? `${base.mount.dir}/${base.basePath}` : base.basePath;

    return {
      basePath: result.code === 0 ? baseFullPath : null,
      baseRef: base.baseRef,
    };
  };
};

/**
 * Enforce repo naming and layout conventions on newly introduced paths without
 * failing edits or same-rule renames on pre-existing legacy paths.
 */
export const checkConventions = async (
  files: string[],
  inspectBasePath: InspectBasePath = createBasePathInspector(),
): Promise<string[]> => {
  const candidates = [...new Set(files)]
    .map((file) => ({ file, violations: findConventionRuleViolations(file) }))
    .filter(({ violations }) => violations.length > 0);

  if (candidates.length === 0) return [];

  const statuses = await Promise.all(candidates.map(({ file }) => inspectBasePath(file)));

  return candidates.flatMap(({ violations }, index) => {
    const status = statuses[index];
    if (!status) return [];

    const preExistingRules = new Set(
      status.basePath
        ? findConventionRuleViolations(status.basePath).map((violation) => violation.rule)
        : [],
    );

    return violations
      .filter((violation) => !preExistingRules.has(violation.rule))
      .map((violation) => `${violation.message} (new relative to ${status.baseRef})`);
  });
};
