/** @vitest-environment node */
import { mkdir, mkdtemp, readFile, rm, unlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { isFileParseWorkerCacheValid, writeFileParseWorkerCache } from './fileParseWorkerCache.mts';

let directory: string;
let worker: string;
let source: string;
let config: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'worker-cache-'));
  worker = path.join(directory, 'worker.mjs');
  source = path.join(directory, 'source.ts');
  config = path.join(directory, 'package.json');
  await Promise.all([
    writeFile(worker, 'built worker'),
    writeFile(source, 'source'),
    writeFile(config, '{}'),
  ]);
});
afterEach(() => rm(directory, { force: true, recursive: true }));

const save = () => writeFileParseWorkerCache(worker, [source, config]);

describe('file parse worker cache', () => {
  it('reuses unchanged content even if timestamps change', async () => {
    await save();
    await utimes(source, new Date(), new Date());
    expect(await isFileParseWorkerCacheValid(worker)).toBe(true);
  });

  it.each(['source', 'config', 'output'])('invalidates changed %s content', async (kind) => {
    await save();
    await writeFile(kind === 'source' ? source : kind === 'config' ? config : worker, 'changed');
    expect(await isFileParseWorkerCacheValid(worker)).toBe(false);
  });

  it.each(['source', 'output', 'metadata'])('rebuilds when %s is missing', async (kind) => {
    await save();
    await unlink(kind === 'source' ? source : kind === 'output' ? worker : `${worker}.cache.json`);
    expect(await isFileParseWorkerCacheValid(worker)).toBe(false);
  });

  it.each(['{', '{}', '{"inputs":[],"fingerprint":"bad"}'])(
    'rejects invalid metadata: %s',
    async (metadata) => {
      await writeFile(`${worker}.cache.json`, metadata);
      expect(await isFileParseWorkerCacheValid(worker)).toBe(false);
    },
  );

  it('keeps filesystem errors visible', async () => {
    await mkdir(`${worker}.cache.json`);
    await expect(isFileParseWorkerCacheValid(worker)).rejects.toThrow();
  });

  it('invalidates when an initially absent lockfile appears', async () => {
    const lockfile = path.join(directory, 'pnpm-lock.yaml');
    await writeFileParseWorkerCache(worker, [source, lockfile]);
    expect(await isFileParseWorkerCacheValid(worker)).toBe(true);
    await writeFile(lockfile, 'new dependencies');
    expect(await isFileParseWorkerCacheValid(worker)).toBe(false);
  });

  it('records the output alongside the inputs', async () => {
    await save();
    const metadata = JSON.parse(await readFile(`${worker}.cache.json`, 'utf8'));
    expect(metadata.inputs).toEqual([config, source, worker].sort());
  });
});
