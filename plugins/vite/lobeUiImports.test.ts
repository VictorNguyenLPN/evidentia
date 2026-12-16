import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { build, createServer, type Plugin } from 'vite';
import { describe, expect, it } from 'vitest';

import { __testing, lobeUiImports, parseBarrel } from './lobeUiImports';

const ENTRY_ID = '\0lobe-ui-imports-fixture.mjs';

const fixturePlugin: Plugin = {
  name: 'lobe-ui-imports-fixture',
  load(id) {
    if (id !== ENTRY_ID) return;

    return `
      import { Button, ConfigProvider, ErrorBoundary, Flexbox } from '@lobehub/ui';
      export { ConfigProvider, ErrorBoundary, Flexbox, Button };
      export * from '@lobehub/ui/brand';
      export const loadToast = () => import('@lobehub/ui');
    `;
  },
  resolveId(id) {
    if (id === 'virtual:lobe-ui-imports-fixture') return ENTRY_ID;
  },
};

describe('parseBarrel', () => {
  it('maps exported members to their source modules', () => {
    const code = [
      'import FlexBasic_default from "./Flex/FlexBasic.mjs";',
      'import Foo, { bar, baz as qux } from "./Foo/index.mjs";',
      'import { rehypeStreamAnimated } from "@lobehub/streamdown";',
      'export { FlexBasic_default as Flexbox, Foo, bar, qux, rehypeStreamAnimated };',
    ].join('\n');

    expect(parseBarrel(code, '')).toEqual({
      Flexbox: { imported: 'default', source: '@lobehub/ui/es/Flex/FlexBasic' },
      Foo: { imported: 'default', source: '@lobehub/ui/es/Foo/index' },
      bar: { imported: 'bar', source: '@lobehub/ui/es/Foo/index' },
      qux: { imported: 'baz', source: '@lobehub/ui/es/Foo/index' },
      rehypeStreamAnimated: { imported: 'rehypeStreamAnimated', source: '@lobehub/streamdown' },
    });
    expect(parseBarrel('import X from "../Foo/X.mjs";\nexport { X };', 'chat/')).toEqual({
      X: { imported: 'default', source: '@lobehub/ui/es/Foo/X' },
    });
  });
});

describe('lobeUiImports', () => {
  it('resolves the UI provider and modal host from the same install in a nested app', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'lobe-ui-imports-'));
    const nestedUi = path.join(root, 'node_modules/@lobehub/ui');
    let server: Awaited<ReturnType<typeof createServer>> | undefined;

    try {
      await mkdir(path.join(nestedUi, 'es'), { recursive: true });
      await Promise.all([
        writeFile(
          path.join(root, 'entry.mjs'),
          "import { ConfigProvider, ModalHost } from '@lobehub/ui'; export { ConfigProvider, ModalHost };",
        ),
        writeFile(
          path.join(nestedUi, 'package.json'),
          JSON.stringify({ exports: { './es/*': './es/unused.mjs' }, name: '@lobehub/ui' }),
        ),
        writeFile(path.join(nestedUi, 'es/unused.mjs'), 'export {};'),
      ]);
      server = await createServer({
        configFile: false,
        logLevel: 'silent',
        optimizeDeps: { noDiscovery: true },
        plugins: [...lobeUiImports()],
        root,
        server: { watch: null, ws: false },
      });

      const entry = await server.transformRequest('/entry.mjs');
      const host = await server.transformRequest(`${__testing.NAMED_EXPORT_PREFIX}:ModalHost`);

      expect(entry?.code).toContain('/es/ConfigProvider/index.mjs');
      expect(host?.code).toContain('/es/Modal/imperative.mjs');
    } finally {
      await server?.close();
      await rm(root, { force: true, recursive: true });
    }
  });

  it('rewrites UI imports from versioned dependency modules in dev', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      plugins: [...lobeUiImports()],
      server: { watch: null, ws: false },
    });

    try {
      const avatar = await server.transformRequest(
        '/node_modules/@lobehub/icons/es/features/IconAvatar/index.mjs?v=abc123',
      );

      expect(avatar?.code).toContain('/es/Flex/Center.mjs');
      expect(avatar?.code).not.toMatch(/@lobehub\/ui\/es\/index\.mjs/);
    } finally {
      await server.close();
    }
  });

  it('rewrites barrel imports to deep imports', async () => {
    const result = await build({
      build: {
        minify: false,
        rolldownOptions: {
          external: [/^@lobehub\/ui\/es\//, /node_modules\/react-error-boundary\//],
          input: 'virtual:lobe-ui-imports-fixture',
        },
        write: false,
      },
      configFile: false,
      logLevel: 'silent',
      plugins: [fixturePlugin, ...lobeUiImports()],
    });

    const outputs = Array.isArray(result) ? result : [result];
    const code = outputs
      .flatMap(({ output }) => output)
      .filter((item) => item.type === 'chunk')
      .map((item) => item.code)
      .join('\n');

    expect(code).toContain('@lobehub/ui/es/ConfigProvider/');
    expect(code).toContain('@lobehub/ui/es/Flex/FlexBasic');
    expect(code).toContain('@lobehub/ui/es/Button/');
    expect(code).toContain('react-error-boundary');
    expect(code).not.toMatch(/from ["']react-error-boundary["']/);
    expect(code).not.toMatch(/from ["']@lobehub\/ui["']/);
    expect(code).toContain('@lobehub/ui/es/brand/index');
    expect(code).toContain('@lobehub/ui/es/index');
  });
});
