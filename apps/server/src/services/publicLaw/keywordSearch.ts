import { execFile } from 'node:child_process';
import { rmSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';

import { getLegalIndexRevision } from '@/database/models/legalDocumentIndex';
import {
  readLegalKeywordCorpus,
  readLegalKeywordHits,
} from '@/database/models/legalDocumentKeywordSearch';
import type { LobeChatDatabase } from '@/database/types';

import { keywordProcessEnv, startKeywordProcess } from './keywordProcess';

type KeywordProcess = Awaited<ReturnType<typeof startKeywordProcess>>;

interface KeywordIndex {
  directory: string | null;
  process?: Promise<KeywordProcess>;
  retired: boolean;
  revision: number;
  users: number;
}

interface KeywordIndexState {
  active?: KeywordIndex;
  building?: Promise<KeywordIndex>;
}

const indexes = new WeakMap<LobeChatDatabase, KeywordIndexState>();
let root: Promise<string> | undefined;
const executable = () => process.env.PUBLIC_LAW_BM25_PYTHON || 'python3';
const workerPath = () =>
  path.join(
    /* turbopackIgnore: true */ process.cwd(),
    'apps/server/src/services/publicLaw/bm25s/worker.py',
  );

const writeIndex = (directory: string, payload: unknown) =>
  new Promise<void>((resolve, reject) => {
    const child = execFile(
      /* turbopackIgnore: true */ executable(),
      [workerPath(), 'build', directory],
      {
        env: keywordProcessEnv(),
        timeout: 30_000,
      },
      (error) => (error ? reject(error) : resolve()),
    );
    child.stdin?.on('error', () => {});
    child.stdin?.end(JSON.stringify(payload));
  });

const start = (directory: string) => startKeywordProcess(executable(), workerPath(), directory);

const build = async (db: LobeChatDatabase, revision: number): Promise<KeywordIndex> => {
  const documents = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('statement_timeout', '15000', true)`);
    return readLegalKeywordCorpus(tx);
  });
  if (!documents.length) return { directory: null, retired: false, revision, users: 0 };
  root ??= mkdtemp(path.join(tmpdir(), 'evidentia-public-law-bm25-')).then(
    (directory) => {
      process.once('exit', () => rmSync(directory, { force: true, recursive: true }));
      return directory;
    },
    (error) => {
      root = undefined;
      throw error;
    },
  );
  const directory = await mkdtemp(path.join(await root, 'index-'));
  try {
    await writeIndex(directory, documents);
    const process = await start(directory);
    return { directory, process: Promise.resolve(process), retired: false, revision, users: 0 };
  } catch (error) {
    await rm(directory, { force: true, recursive: true });
    throw error;
  }
};

const removeUnused = async (index: KeywordIndex) => {
  if (!index.retired || index.users || !index.directory) return;
  const directory = index.directory;
  index.directory = null;
  const worker = await index.process?.catch(() => undefined);
  worker?.stop();
  await worker?.closed;
  await rm(directory, { force: true, recursive: true });
};

const getIndex = async (db: LobeChatDatabase, revision: number, signal: AbortSignal) => {
  const state = indexes.get(db) ?? {};
  indexes.set(db, state);
  while (!state.active || state.active.revision < revision) {
    signal.throwIfAborted();
    state.building ??= build(db, revision)
      .then((index) => {
        const previous = state.active;
        state.active = index;
        if (previous) {
          previous.retired = true;
          void removeUnused(previous).catch(() => {});
        }
        return index;
      })
      .finally(() => {
        state.building = undefined;
      });
    await state.building;
  }
  signal.throwIfAborted();
  state.active.users++;
  return state.active;
};

export const retrievePublicLawByKeyword = async (
  db: LobeChatDatabase,
  query: string,
  limit: number,
  excerptLength: number,
  signal: AbortSignal,
) => {
  let index: KeywordIndex | undefined;
  try {
    const revision = await getLegalIndexRevision(db);
    index = await getIndex(db, revision, signal);
    if (!index.directory) return [];
    signal.throwIfAborted();
    const existing = index.process;
    const current = await existing?.catch(() => undefined);
    if (!current?.isRunning() && index.process === existing) index.process = start(index.directory);
    const worker = await index.process;
    if (!worker) throw new Error('Keyword worker unavailable');
    const hits = await worker.search(query, limit, signal);
    return await readLegalKeywordHits(db, hits, excerptLength);
  } catch (error) {
    signal.throwIfAborted();
    throw new TRPCError({
      cause: error,
      code: 'BAD_GATEWAY',
      message: 'Public Laws keyword search failed',
    });
  } finally {
    if (index) {
      index.users--;
      void removeUnused(index).catch(() => {});
    }
  }
};
