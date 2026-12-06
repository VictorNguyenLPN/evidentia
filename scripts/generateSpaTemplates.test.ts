import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, it } from 'vitest';

it('serves the local Web build on every device, even when stale mobile output exists', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'evidentia-templates-'));
  try {
    for (const dir of ['dist/desktop', 'dist/mobile', 'src/app/spa/[variants]/[[...path]]']) {
      mkdirSync(path.join(root, dir), { recursive: true });
    }
    writeFileSync(
      path.join(root, 'dist/desktop/index.html'),
      '<script src="/_spa/local.js"></script>',
    );
    writeFileSync(
      path.join(root, 'dist/mobile/index.html'),
      '<script src="https://upstream.invalid/mobile.js"></script>',
    );
    execFileSync(process.execPath, [
      path.resolve(import.meta.dirname, 'generateSpaTemplates.mts'),
      root,
    ]);
    const outputPath = path.join(root, 'src/app/spa/[variants]/[[...path]]/spaHtmlTemplates.ts');
    const output = readFileSync(outputPath, 'utf8');
    expect(output).not.toContain('upstream.invalid');
    const templates = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '--eval',
          'console.log(JSON.stringify(await import(process.argv[1])))',
          outputPath,
        ],
        { encoding: 'utf8' },
      ),
    );
    expect(templates.desktopHtmlTemplate).toContain('/_spa/local.js');
    expect(templates.mobileHtmlTemplate).toBe(templates.desktopHtmlTemplate);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
