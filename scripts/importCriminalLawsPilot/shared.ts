import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import type { LegalSection } from '@lobechat/types';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { z } from 'zod';

import { legalDocuments } from '../../packages/database/src/schemas/legalDocument';

const sectionSchema: z.ZodType<LegalSection> = z.strictObject({
  children: z.array(z.lazy(() => sectionSchema)),
  heading: z.string(),
  paragraphs: z.array(z.string()),
});

const documentSchema = z.strictObject({
  body: z.strictObject({ preamble: z.array(z.string()), sections: z.array(sectionSchema) }),
  effectDate: z.string().nullable(),
  effectStatus: z.string().nullable(),
  id: z.string().min(1),
  identity: z.string(),
  issueDate: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  sourceUrl: z.url().refine((value) => new URL(value).hostname === 'vbpl.vn'),
  title: z.string().min(1),
  warningCount: z.int().nonnegative(),
});

const main = async () => {
  const { values } = parseArgs({
    options: {
      apply: { type: 'boolean', default: false },
      source: { type: 'string' },
    },
  });
  if (!values.source) throw new Error('Required: --source <document JSON>; optional --apply');
  const input: unknown = JSON.parse(await readFile(values.source, 'utf8'));
  const documents = z.array(documentSchema).min(1).parse(input);
  assert.equal(
    new Set(documents.map(({ id }) => id)).size,
    documents.length,
    'Duplicate document ID',
  );
  if (!values.apply) {
    console.log(JSON.stringify({ documents: documents.length, dryRun: true }));
    return;
  }
  if (
    !process.env.DATABASE_URL ||
    process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname)
  )
    throw new Error('Only a local development DB is allowed');

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const db = drizzle(pool);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('shared-legal-pilot'))`);
      for (const document of documents) {
        await tx.insert(legalDocuments).values(document).onConflictDoNothing();
        const [stored] = await tx
          .select()
          .from(legalDocuments)
          .where(eq(legalDocuments.id, document.id));
        const {
          accessedAt: _accessedAt,
          createdAt: _createdAt,
          updatedAt: _updatedAt,
          ...payload
        } = stored;
        assert.deepEqual(payload, document, 'Refusing to replace an existing changed shared law');
      }
    });
    console.log(JSON.stringify({ documents: documents.length }));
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
