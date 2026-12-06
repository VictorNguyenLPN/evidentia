import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import {
  legalDocumentChunks,
  legalDocuments,
} from '../../packages/database/src/schemas/legalDocument';
import { insertInBatches } from '../../packages/database/src/utils/batchInsert';
import { buildLegalDocumentBody } from '../../packages/utils/src/legalDocument';
import { preparePilot, sha256 } from './prepare';

const main = async () => {
  const { values } = parseArgs({
    options: {
      apply: { type: 'boolean', default: false },
      source: { type: 'string' },
      audit: { type: 'string' },
    },
  });
  if (!values.source || !values.audit)
    throw new Error('Required: --source <JSON> --audit <audit-results.json>; optional --apply');
  const bytes = await readFile(values.source);
  const plan = preparePilot(bytes, await readFile(values.audit, 'utf8'));
  const summary = {
    documents: plan.documents.length,
    chunks: plan.documents.reduce((n, doc) => n + doc.chunks.length, 0),
    sourceSha256: plan.sourceSha256,
    embeddings: 0,
  };
  if (!values.apply) {
    console.log(JSON.stringify({ ...summary, dryRun: true }));
    return;
  }
  if (
    !process.env.DATABASE_URL ||
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname)
  )
    throw new Error('Only a local development DB is allowed');
  // The phase-2 archive is the original source, not the old reconstructed Page content.
  const archive = '.local/central-criminal-laws-pilot/CentralCriminalLaws.original.json';
  assert.equal(sha256(await readFile(archive)), plan.sourceSha256, 'Original archive must match');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = drizzle(pool);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('shared-legal-pilot'))`);
      for (const doc of plan.documents) {
        const source = doc.metadata.legal.sourceMetadata;
        const values = {
          body: buildLegalDocumentBody(
            doc.chunks.map((chunk) => ({
              hierarchy_path: chunk.metadata.legal.hierarchyPath,
              text: chunk.text,
            })),
          ),
          effectDate: typeof source.effect_date === 'string' ? source.effect_date : null,
          effectStatus: typeof source.effect_status === 'string' ? source.effect_status : null,
          id: doc.sourceId,
          identity: doc.identity,
          issueDate: typeof source.issue_date === 'string' ? source.issue_date : null,
          metadata: doc.metadata,
          sourceSha256: plan.sourceSha256,
          sourceUrl: doc.sourceUrl,
          title: doc.title,
          warningCount: doc.warnings.length,
        };
        await tx.insert(legalDocuments).values(values).onConflictDoNothing();
        const [stored] = await tx
          .select()
          .from(legalDocuments)
          .where(eq(legalDocuments.id, doc.sourceId));
        const {
          accessedAt: _accessedAt,
          createdAt: _createdAt,
          updatedAt: _updatedAt,
          ...payload
        } = stored;
        assert.deepEqual(payload, values, 'Refusing to replace an existing changed shared law');
        const newChunks = doc.chunks.map((chunk) => ({
          id: chunk.sourceId,
          documentId: doc.sourceId,
          index: chunk.index,
          text: chunk.text,
          metadata: chunk.metadata,
        }));
        await insertInBatches(newChunks, (batch) =>
          tx.insert(legalDocumentChunks).values(batch).onConflictDoNothing(),
        );
        const savedChunks = await tx
          .select()
          .from(legalDocumentChunks)
          .where(eq(legalDocumentChunks.documentId, doc.sourceId))
          .orderBy(legalDocumentChunks.index);
        assert.deepEqual(savedChunks, newChunks, 'Stored source chunks differ');
      }
    });
    assert.equal(sha256(await readFile(values.source)), plan.sourceSha256);
    await writeFile(
      '.local/central-criminal-laws-pilot/shared-import-result.json',
      `${JSON.stringify(summary, null, 2)}\n`,
    );
    console.log(JSON.stringify(summary));
  } finally {
    await pool.end();
  }
};

main().catch((error: unknown) => {
  console.error(
    error instanceof Error && !('query' in error)
      ? error.message.slice(0, 400)
      : 'Shared-law import failed; inspect local DB before retrying.',
  );
  process.exitCode = 1;
});
