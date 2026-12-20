import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, it } from 'vitest';

import { startKeywordProcess } from './keywordProcess';

it('reuses one process for concurrent searches and retains other requests after cancellation', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'evidentia-keyword-worker-'));
  const program = path.join(directory, 'worker.cjs');
  await writeFile(
    program,
    `
    const { createInterface } = require('node:readline');
    console.log('{"ready":true}');
    createInterface({ input: process.stdin }).on('line', (line) => {
      const { id, query } = JSON.parse(line);
      setTimeout(() => console.log(JSON.stringify({
        id, hits: [{ id: query, score: process.pid }],
      })), query === 'cancelled' ? 25 : 0);
    });
  `,
  );
  let worker: Awaited<ReturnType<typeof startKeywordProcess>> | undefined;
  try {
    worker = await startKeywordProcess(process.execPath, program, directory);
    const controller = new AbortController();
    const pending = worker.search('cancelled', 1, controller.signal);
    const cancelled = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await cancelled;
    const [[first], [second]] = await Promise.all([
      worker.search('first', 1, new AbortController().signal),
      worker.search('second', 1, new AbortController().signal),
    ]);
    expect([first.id, second.id]).toEqual(['first', 'second']);
    expect(first.score).toBe(second.score);
  } finally {
    worker?.stop();
    await worker?.closed;
    await rm(directory, { force: true, recursive: true });
  }
});
