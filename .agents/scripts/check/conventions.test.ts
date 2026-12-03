import { describe, expect, it, vi } from 'vitest';

import { checkConventions, findConventionViolations } from './conventions';

describe('findConventionViolations', () => {
  it.each([
    ['src/features/Agent/const.ts', 'const.ts', 'constants.ts'],
    ['src/features/Agent/const.tsx', 'const.tsx', 'constants.tsx'],
    ['apps/server/src/services/foo/type.ts', 'type.ts', 'types.ts'],
    ['src/features/Agent/type.tsx', 'type.tsx', 'types.tsx'],
    ['src/features/Agent/styles.ts', 'styles.ts', 'style.ts'],
    ['src/features/Agent/styles.tsx', 'styles.tsx', 'style.tsx'],
    ['packages/utils/src/helpers.ts', 'helpers.ts', 'utils.ts'],
    ['src/features/Agent/helpers.tsx', 'helpers.tsx', 'utils.tsx'],
  ])('flags disallowed shared filename %s -> %s', (file, disallowed, replacement) => {
    const violations = findConventionViolations(file);

    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain(`disallowed shared filename "${disallowed}"`);
    expect(violations[0]).toContain(`use "${replacement}" instead`);
  });

  it('allows standard shared filenames, hooks, tests, exemptions, and non-app roots', () => {
    const allowed = [
      'src/features/Agent/constants.ts',
      'src/features/Agent/types.ts',
      'src/features/Agent/style.ts',
      'src/features/Agent/utils.ts',
      'src/features/Agent/const.test.ts',
      'src/hooks/useHelpers.ts',
      'src/features/Agent/type.d.ts',
      'src/features/Agent/schema.gen.ts',
      'packages/sdk/src/generated/type.ts',
      'packages/locales/src/default/type.ts',
      'scripts/helpers.ts',
      '.agents/scripts/check/types.ts',
    ];

    for (const file of allowed) {
      expect(findConventionViolations(file), file).toEqual([]);
    }
  });

  it('flags helpers/ directories across src, apps, and packages', () => {
    for (const file of [
      'src/features/Agent/helpers/format.ts',
      'src/helpers/isWeb.ts',
      'apps/server/src/services/foo/helpers/index.ts',
      'packages/model-runtime/src/helpers/parse.ts',
    ]) {
      const violations = findConventionViolations(file);
      expect(violations, file).toHaveLength(1);
      expect(violations[0]).toContain('disallowed "helpers/" directory');
    }
  });

  it('flags features/ directories inside src/routes/ while allowing src/features/ and layouts', () => {
    expect(findConventionViolations('src/routes/(main)/agent/features/Header.tsx')).toEqual([
      expect.stringContaining('disallowed "features/" directory inside src/routes/'),
    ]);
    expect(findConventionViolations('src/features/Agent/Header.tsx')).toEqual([]);
    expect(findConventionViolations('src/routes/(main)/agent/_layout/index.tsx')).toEqual([]);
  });

  it('reports every violation on a path and handles Windows separators', () => {
    const violations = findConventionViolations(
      'src\\routes\\(main)\\agent\\features\\helpers\\const.ts',
    );

    expect(violations).toHaveLength(3);
    expect(violations[0]).toContain('disallowed shared filename "const.ts"');
    expect(violations[1]).toContain('disallowed "helpers/" directory');
    expect(violations[2]).toContain('disallowed "features/" directory inside src/routes/');
  });
});

describe('checkConventions', () => {
  it('fails new violating paths, skips pre-existing legacy paths, and deduplicates inputs', async () => {
    const inspectBasePath = vi.fn(async (file: string) => ({
      basePath: file.includes('Legacy') ? file : null,
      baseRef: 'origin/main',
    }));

    const errors = await checkConventions(
      [
        'src/features/NewFeature/const.ts',
        'src/features/NewFeature/const.ts',
        'src/features/LegacyFeature/type.ts',
        'src/features/CleanFeature/constants.ts',
      ],
      inspectBasePath,
    );

    expect(inspectBasePath).toHaveBeenCalledTimes(2);
    expect(inspectBasePath).toHaveBeenCalledWith('src/features/NewFeature/const.ts');
    expect(inspectBasePath).toHaveBeenCalledWith('src/features/LegacyFeature/type.ts');
    expect(errors).toEqual([
      expect.stringContaining(
        'src/features/NewFeature/const.ts: disallowed shared filename "const.ts"; use "constants.ts" instead',
      ),
    ]);
    expect(errors[0]).toContain('(new relative to origin/main)');
  });

  it('allows renaming a legacy filename inside src/routes/**/features/ without re-triggering the directory rule', async () => {
    const errors = await checkConventions(
      ['src/routes/(main)/community/features/constants.ts'],
      async () => ({
        basePath: 'src/routes/(main)/community/features/const.ts',
        baseRef: 'HEAD',
      }),
    );

    expect(errors).toEqual([]);
  });

  it('fails when renaming a clean file into a disallowed shared filename', async () => {
    const errors = await checkConventions(['src/features/A/const.ts'], async () => ({
      basePath: 'src/features/A/constants.ts',
      baseRef: 'HEAD',
    }));

    expect(errors).toEqual([
      expect.stringContaining(
        'src/features/A/const.ts: disallowed shared filename "const.ts"; use "constants.ts" instead',
      ),
    ]);
  });

  it('fails when moving a legacy routes/**/features file into a newly introduced helpers/ directory', async () => {
    const errors = await checkConventions(['src/helpers/Panel.tsx'], async () => ({
      basePath: 'src/routes/(main)/agent/features/Panel.tsx',
      baseRef: 'HEAD',
    }));

    expect(errors).toEqual([expect.stringContaining('disallowed "helpers/" directory')]);
  });

  it('skips cleanly when the base ref cannot be inspected', async () => {
    const inspectBasePath = vi.fn(async () => undefined);

    await expect(
      checkConventions(['src/routes/(main)/agent/features/Panel.tsx'], inspectBasePath),
    ).resolves.toEqual([]);
    expect(inspectBasePath).toHaveBeenCalledTimes(1);
  });
});
