import { constants } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import { users } from '../../packages/database/src/schemas/user';
import { importDiagnostic, ImportFailure } from './diagnostics';
import { importPilot } from './import';
import { PILOT_NAME, preparePilot, sha256 } from './prepare';

let databaseCommitted = false;

const main = async () => {
  const { values } = parseArgs({
    options: {
      apply: { default: false, type: 'boolean' },
      audit: { type: 'string' },
      owner: { type: 'string' },
      source: { type: 'string' },
    },
    strict: true,
  });
  if (!values.source || !values.audit || !values.owner) {
    throw new ImportFailure('SOURCE_AUDIT_AND_OWNER_REQUIRED');
  }
  const [source, audit] = await Promise.all([
    readFile(values.source),
    readFile(values.audit, 'utf8'),
  ]);
  const plan = preparePilot(source, audit);
  const directory = path.resolve('.local/central-criminal-laws-pilot');
  await mkdir(directory, { recursive: true });
  const summary = {
    documents: plan.documents.map((doc) => ({
      canonicalVersions: doc.metadata.legal.provisionVersions.length,
      chunks: doc.chunks.length,
      identity: doc.identity,
      sourceId: doc.sourceId,
      title: doc.title,
      warningCounts: doc.metadata.quality.warningCounts,
      warnings: doc.warnings.length,
    })),
    embeddingsRequested: false,
    knowledgeBaseName: PILOT_NAME,
    ownerId: values.owner,
    sourceSha256: plan.sourceSha256,
  };
  await writeFile(path.join(directory, 'plan.json'), `${JSON.stringify(summary, null, 2)}\n`);
  if (!values.apply) {
    console.log(JSON.stringify({ ...summary, dryRun: true }, null, 2));
    return;
  }
  if (!process.env.DATABASE_URL || process.env.NODE_ENV === 'production') {
    throw new ImportFailure('LOCAL_DATABASE_REQUIRED');
  }
  const target = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
    throw new ImportFailure('LOCAL_DATABASE_REQUIRED');
  }
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10_000,
    max: 1,
  });
  try {
    const db = drizzle(pool);
    const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.id, values.owner));
    if (!owner) throw new ImportFailure('IMPORT_OWNER_NOT_FOUND');
    const archivePath = path.join(directory, 'CentralCriminalLaws.original.json');
    if (path.resolve(values.source) === archivePath) throw new ImportFailure('SOURCE_IS_ARCHIVE');
    try {
      await writeFile(archivePath, source, { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    }
    if (sha256(await readFile(archivePath)) !== plan.sourceSha256)
      throw new ImportFailure('SOURCE_ARCHIVE_MISMATCH');
    const auditArchive = path.join(directory, 'source-audit.original.json');
    try {
      await copyFile(values.audit, auditArchive, constants.COPYFILE_EXCL);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    }
    if ((await readFile(auditArchive, 'utf8')) !== audit)
      throw new ImportFailure('AUDIT_ARCHIVE_MISMATCH');
    const result = await importPilot(db, owner.id, plan, archivePath);
    databaseCommitted = true;
    console.log(
      JSON.stringify({ code: result.reused ? 'IMPORT_ALREADY_COMMITTED' : 'IMPORT_COMMITTED' }),
    );
    if (sha256(await readFile(values.source)) !== plan.sourceSha256)
      throw new ImportFailure('SOURCE_CHANGED_AFTER_COMMIT');
    try {
      await writeFile(
        path.join(directory, result.reused ? 'rerun-result.json' : 'import-result.json'),
        `${JSON.stringify(result, null, 2)}\n`,
      );
    } catch {
      throw new ImportFailure('RESULT_WRITE_FAILED');
    }
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
};

main().catch((error: unknown) => {
  console.error(JSON.stringify(importDiagnostic(error, databaseCommitted)));
  process.exitCode = 1;
});
