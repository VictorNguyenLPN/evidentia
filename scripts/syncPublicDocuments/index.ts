import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import {
  applyPublicLawImportBatch,
  discardPublicLawImportBatch,
  getPublicLawRevisionSyncStatus,
  listPublicLawImportBatches,
  previewPublicLawImport,
  PublicLawImportError,
  stagePublicLawImport,
} from '../../apps/server/src/services/admin/publicLawCrawler';
import {
  classifyCandidates,
  parseImportInput,
  summarizeCandidates,
} from '../../apps/server/src/services/admin/publicLawCrawler/normalize';
import * as schema from '../../packages/database/src/schemas';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export const assertDatabaseAllowed = (
  databaseUrl: string | undefined,
  options: { allowRemote?: boolean; nodeEnv?: string } = {},
) => {
  if (!databaseUrl) {
    throw new PublicLawImportError('INVALID_IMPORT_PAYLOAD', 'DATABASE_URL is required.');
  }
  if (options.allowRemote) return;
  if (options.nodeEnv === 'production') {
    throw new PublicLawImportError(
      'INVALID_IMPORT_PAYLOAD',
      'Refusing to write in NODE_ENV=production without --allow-remote.',
    );
  }
  let hostname: string;
  try {
    hostname = new URL(databaseUrl).hostname.toLowerCase();
  } catch {
    throw new PublicLawImportError('INVALID_IMPORT_PAYLOAD', 'DATABASE_URL is not a valid URL.');
  }
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new PublicLawImportError(
      'INVALID_IMPORT_PAYLOAD',
      `Refusing non-local database host "${hostname}" without --allow-remote.`,
    );
  }
};

export const runOfflineDryRun = (rawInput: unknown, sourceRef?: string) => {
  const parsed = parseImportInput(rawInput, { sourceRef });
  const classified = classifyCandidates(parsed, []);
  return {
    candidates: classified.map((c) => ({
      action: c.action,
      changedFields: c.changedFields,
      errors: c.errors,
      identity: c.identity,
      position: c.position,
      sourceKey: c.sourceKey,
      sourceUrl: c.sourceUrl,
      targetDocumentId: c.targetDocumentId,
      title: c.title,
      warnings: c.warnings,
    })),
    crawlerErrors: parsed.crawlerErrors,
    dryRun: true,
    offline: true,
    payloadSha256: parsed.payloadSha256,
    sourceKind: parsed.sourceKind,
    sourceRef: parsed.sourceRef,
    summary: summarizeCandidates(classified, parsed.crawlerErrors),
  };
};

const readSourceJson = async (sourcePath: string) => {
  const raw = await readFile(sourcePath, 'utf8');
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new PublicLawImportError('INVALID_IMPORT_PAYLOAD', `Invalid JSON file: ${sourcePath}`);
  }
};

const withDatabase = async <T>(
  databaseUrl: string,
  fn: (db: ReturnType<typeof drizzle<typeof schema>>) => Promise<T>,
) => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  try {
    const db = drizzle(pool, { schema });
    return await fn(db);
  } finally {
    await pool.end();
  }
};

const main = async () => {
  const { values } = parseArgs({
    options: {
      actor: { default: 'local-cli', type: 'string' },
      'allow-partial': { default: false, type: 'boolean' },
      'allow-remote': { default: false, type: 'boolean' },
      apply: { default: false, type: 'boolean' },
      'batch-id': { type: 'string' },
      discard: { default: false, type: 'boolean' },
      'no-prepare-chunks': { default: false, type: 'boolean' },
      offline: { default: false, type: 'boolean' },
      'publish-embeddings': { default: false, type: 'boolean' },
      reason: { type: 'string' },
      source: { type: 'string' },
      stage: { default: false, type: 'boolean' },
      status: { default: false, type: 'boolean' },
    },
  });

  if (values.status) {
    assertDatabaseAllowed(process.env.DATABASE_URL, {
      allowRemote: values['allow-remote'],
      nodeEnv: process.env.NODE_ENV,
    });
    const output = await withDatabase(process.env.DATABASE_URL!, async (db) => ({
      batches: await listPublicLawImportBatches(db, { limit: 10, offset: 0 }),
      syncStatus: await getPublicLawRevisionSyncStatus(db),
    }));
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  if (values.discard) {
    if (!values['batch-id']) {
      throw new PublicLawImportError('INVALID_IMPORT_PAYLOAD', '--batch-id is required for --discard.');
    }
    assertDatabaseAllowed(process.env.DATABASE_URL, {
      allowRemote: values['allow-remote'],
      nodeEnv: process.env.NODE_ENV,
    });
    const result = await withDatabase(process.env.DATABASE_URL!, (db) =>
      discardPublicLawImportBatch(db, values.actor, values['batch-id']!, values.reason),
    );
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (values.apply && values['batch-id'] && !values.source) {
    assertDatabaseAllowed(process.env.DATABASE_URL, {
      allowRemote: values['allow-remote'],
      nodeEnv: process.env.NODE_ENV,
    });
    const result = await withDatabase(process.env.DATABASE_URL!, (db) =>
      applyPublicLawImportBatch(db, values.actor, values['batch-id']!, {
        allowPartial: values['allow-partial'],
        prepareChunks: !values['no-prepare-chunks'],
        publishEmbeddings: values['publish-embeddings'],
      }),
    );
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (!values.source) {
    throw new PublicLawImportError(
      'INVALID_IMPORT_PAYLOAD',
      'Pass --source <file.json>, --apply --batch-id <id>, --discard --batch-id <id>, or --status.',
    );
  }

  const rawInput = await readSourceJson(values.source);

  // Default mode: dry-run (never writes to DB)
  if (!values.stage && !values.apply) {
    if (values.offline || !process.env.DATABASE_URL) {
      console.log(JSON.stringify(runOfflineDryRun(rawInput, values.source), null, 2));
      return;
    }
    const preview = await withDatabase(process.env.DATABASE_URL, (db) =>
      previewPublicLawImport(db, rawInput, { sourceRef: values.source }),
    );
    console.log(JSON.stringify({ dryRun: true, ...preview }, null, 2));
    return;
  }

  assertDatabaseAllowed(process.env.DATABASE_URL, {
    allowRemote: values['allow-remote'],
    nodeEnv: process.env.NODE_ENV,
  });

  if (values.stage && !values.apply) {
    const staged = await withDatabase(process.env.DATABASE_URL!, (db) =>
      stagePublicLawImport(db, values.actor, rawInput, { sourceRef: values.source }),
    );
    console.log(
      JSON.stringify(
        {
          batchId: staged.batch.id,
          reused: staged.reused,
          sourceKind: staged.batch.sourceKind,
          status: staged.batch.status,
          summary: staged.batch.summary,
        },
        null,
        2,
      ),
    );
    return;
  }

  // --apply with --source: stage first, then apply in one operator flow
  const result = await withDatabase(process.env.DATABASE_URL!, async (db) => {
    const staged = await stagePublicLawImport(db, values.actor, rawInput, {
      sourceRef: values.source,
    });
    const applied = await applyPublicLawImportBatch(db, values.actor, staged.batch.id, {
      allowPartial: values['allow-partial'],
      prepareChunks: !values['no-prepare-chunks'],
      publishEmbeddings: values['publish-embeddings'],
    });
    return { reused: staged.reused, ...applied };
  });
  console.log(JSON.stringify(result, null, 2));
};

const isDirectEntry =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').slice(-2).join('/'));

if (isDirectEntry) {
  main().catch((error: unknown) => {
    const code = error instanceof PublicLawImportError ? error.code : 'SYNC_FAILED';
    const message = error instanceof Error ? error.message : 'Unexpected sync failure';
    console.error(JSON.stringify({ code, message }));
    process.exitCode = 1;
  });
}
