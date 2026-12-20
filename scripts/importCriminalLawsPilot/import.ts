import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { CUSTOM_DOCUMENT_FILE_TYPE } from '@lobechat/const';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  documents,
  files,
  knowledgeBaseFiles,
  knowledgeBases,
} from '../../packages/database/src/schemas/file';
import { chunks, documentChunks, embeddings } from '../../packages/database/src/schemas/rag';
import { fileChunks } from '../../packages/database/src/schemas/relations';
import { users } from '../../packages/database/src/schemas/user';
import { insertInBatches } from '../../packages/database/src/utils/batchInsert';
import { idGenerator } from '../../packages/database/src/utils/idGenerator';
import { verifyImportDocument } from './diagnostics';
import type { PilotPlan } from './prepare';
import { PILOT_KEY, PILOT_NAME } from './prepare';

type Database = NodePgDatabase;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const key = (kind: string, sourceId: string) => `${PILOT_KEY}:${kind}:${sourceId}`;

const reportContent = (plan: PilotPlan) =>
  [
    '# Criminal laws pilot — quality review',
    'Unverified source snapshot. These documents preserve supplied text; reconstructed pages are not certified full texts or consolidated current law. Embeddings have not been requested. No agent is connected automatically.',
    `Source SHA-256: ${plan.sourceSha256}`,
    ...plan.documents.map((doc) =>
      [
        `## ${doc.title}`,
        `Source ID: ${doc.sourceId}; source array index: ${doc.sourceIndex}.`,
        `Source: ${doc.sourceUrl}`,
        `Chunks: ${doc.chunks.length}; canonical amendment payloads: ${doc.metadata.legal.provisionVersions.length}; quality observations: ${doc.warnings.length}.`,
        '| Quality observation | Count |\n| --- | ---: |',
        ...Object.entries(doc.metadata.quality.warningCounts).map(
          ([code, count]) => `| ${code} | ${count} |`,
        ),
        'Detailed observations retain their original JSON paths in document/chunk metadata. Repeated amendment payloads are stored once with references; ancestor-scoped amendments have not been applied to leaf text.',
      ].join('\n\n'),
    ),
    'The original byte-for-byte JSON snapshot is retained locally at the archive path in legalImport metadata. This pilot uses existing internal document mirrors, not S3 uploads. It has not validated source authenticity, temporal applicability, or omitted text.',
  ].join('\n\n');

const entries = (plan: PilotPlan, archivePath: string) => [
  ...plan.documents.map((doc) => ({
    ...doc,
    metadata: {
      ...doc.metadata,
      legalImport: { ...doc.metadata.legalImport, sourceArchivePath: archivePath },
    },
  })),
  {
    chunks: [],
    content: reportContent(plan),
    metadata: {
      legalImport: {
        dataset: PILOT_KEY,
        embeddingStatus: 'not_requested',
        sourceArchivePath: archivePath,
        sourceSha256: plan.sourceSha256,
      },
    },
    sourceId: 'quality-report',
    sourceUrl: 'document',
    title: 'Pilot quality report — unverified legal source',
  },
];

const verify = async (
  tx: Transaction,
  ownerId: string,
  kbId: string,
  plan: PilotPlan,
  archivePath: string,
) => {
  const expected = entries(plan, archivePath);
  const rows = await tx.select().from(documents).where(eq(documents.knowledgeBaseId, kbId));
  const memberships = await tx
    .select()
    .from(knowledgeBaseFiles)
    .where(eq(knowledgeBaseFiles.knowledgeBaseId, kbId));
  assert.equal(rows.length, expected.length, 'Unexpected pilot document count');
  assert.equal(memberships.length, expected.length, 'Unexpected KB membership count');
  const fileIds = rows.map((row) => row.fileId).filter((id): id is string => !!id);
  assert.equal(fileIds.length, expected.length);
  const mirrors = await tx.select().from(files).where(inArray(files.id, fileIds));
  const links = await tx.select().from(fileChunks).where(inArray(fileChunks.fileId, fileIds));
  const sourceChunks = links.length
    ? await tx
        .select()
        .from(chunks)
        .where(
          inArray(
            chunks.id,
            links.map((link) => link.chunkId!),
          ),
        )
    : [];
  const docLinks = await tx
    .select()
    .from(documentChunks)
    .where(
      inArray(
        documentChunks.documentId,
        rows.map((row) => row.id),
      ),
    );
  assert.equal(
    sourceChunks.length,
    plan.documents.reduce((n, doc) => n + doc.chunks.length, 0),
  );
  assert.equal(docLinks.length, sourceChunks.length);
  assert.equal(mirrors.length, expected.length);
  for (const row of [...rows, ...mirrors]) {
    assert.equal(row.userId, ownerId);
    assert.equal(row.workspaceId, null);
    assert.equal(row.visibility, 'private');
    assert.notEqual(row.isDeleted, true);
  }
  for (const row of [...memberships, ...links, ...sourceChunks, ...docLinks]) {
    assert.equal(row.userId, ownerId);
    assert.equal(row.workspaceId, null);
  }
  for (const entry of expected)
    verifyImportDocument(entry.sourceId, () => {
      const doc = rows.find((row) => row.clientId === key('document', entry.sourceId));
      assert.ok(doc, 'Missing expected document');
      assert.equal(doc.content, entry.content);
      assert.equal(doc.title, entry.title);
      assert.equal(doc.source, entry.sourceUrl);
      assert.equal(doc.fileType, CUSTOM_DOCUMENT_FILE_TYPE);
      assert.equal(doc.totalCharCount, entry.content.length);
      assert.equal(doc.totalLineCount, entry.content.split('\n').length);
      assert.deepEqual(doc.metadata, entry.metadata);
      const mirror = mirrors.find((row) => row.id === doc.fileId);
      assert.ok(mirror);
      assert.equal(mirror.clientId, key('file', entry.sourceId));
      assert.equal(mirror.url, 'internal://document/placeholder');
      assert.equal(mirror.size, Buffer.byteLength(entry.content));
      assert.equal(mirror.chunkTaskId, null);
      assert.equal(mirror.embeddingTaskId, null);
      assert.deepEqual(mirror.metadata, entry.metadata);
      assert.ok(memberships.some((row) => row.fileId === doc.fileId));
      const ownedChunkIds = new Set(
        links.filter((link) => link.fileId === doc.fileId).map((link) => link.chunkId),
      );
      assert.equal(ownedChunkIds.size, entry.chunks.length);
      for (const chunk of entry.chunks) {
        const stored = sourceChunks.find((row) => row.clientId === key('chunk', chunk.sourceId));
        assert.ok(stored, 'Missing source chunk');
        assert.ok(ownedChunkIds.has(stored.id));
        assert.equal(stored.text, chunk.text);
        assert.equal(stored.index, chunk.index);
        assert.deepEqual(stored.metadata, chunk.metadata);
        assert.ok(
          docLinks.some((link) => link.chunkId === stored.id && link.documentId === doc.id),
        );
      }
    });
  const vectorRows = sourceChunks.length
    ? await tx
        .select({ id: embeddings.id })
        .from(embeddings)
        .where(
          inArray(
            embeddings.chunkId,
            sourceChunks.map((row) => row.id),
          ),
        )
    : [];
  assert.equal(vectorRows.length, 0, 'Pilot must have no embeddings');
  return {
    chunks: sourceChunks.length,
    documents: rows.map((row) => ({
      id: row.id,
      sourceId: row.metadata?.legal?.sourceDocumentId ?? 'quality-report',
      title: row.title,
    })),
    embeddings: vectorRows.length,
    files: mirrors.length,
    knowledgeBaseId: kbId,
    sourceSha256: plan.sourceSha256,
  };
};

export const importPilot = async (
  db: Pick<Database, 'transaction'>,
  ownerId: string,
  plan: PilotPlan,
  archivePath: string,
) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${PILOT_KEY}:${ownerId}`}))`);
    const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.id, ownerId));
    if (!owner) throw new Error('Import owner does not exist');
    const [existing] = await tx
      .select()
      .from(knowledgeBases)
      .where(
        and(
          eq(knowledgeBases.clientId, PILOT_KEY),
          eq(knowledgeBases.userId, ownerId),
          isNull(knowledgeBases.workspaceId),
        ),
      );
    if (existing) {
      assert.equal(existing.visibility, 'private');
      assert.equal(existing.isPublic, false);
      assert.notEqual(existing.isDeleted, true);
      return { ...(await verify(tx, ownerId, existing.id, plan, archivePath)), reused: true };
    }
    const kbId = idGenerator('knowledgeBases');
    await tx.insert(knowledgeBases).values({
      clientId: PILOT_KEY,
      description:
        'Private pilot: 3 criminal-law documents, amendment history and quality report. Source unverified; no embeddings; no automatic agent binding.',
      id: kbId,
      isPublic: false,
      name: PILOT_NAME,
      settings: {
        legalImport: {
          dataset: PILOT_KEY,
          embeddingStatus: 'not_requested',
          sourceSha256: plan.sourceSha256,
          verificationStatus: 'unverified',
        },
      },
      userId: ownerId,
      visibility: 'private',
      workspaceId: null,
    });
    for (const entry of entries(plan, archivePath)) {
      const docId = idGenerator('documents', 16);
      const fileId = idGenerator('files');
      const scope = { userId: ownerId, workspaceId: null };
      // Use the same DB-backed file mirror as DocumentService.createDocument; no parse/task service.
      await tx.insert(files).values({
        ...scope,
        clientId: key('file', entry.sourceId),
        fileType: CUSTOM_DOCUMENT_FILE_TYPE,
        id: fileId,
        metadata: entry.metadata,
        name: entry.title,
        size: Buffer.byteLength(entry.content),
        url: 'internal://document/placeholder',
        visibility: 'private',
      });
      await tx.insert(documents).values({
        ...scope,
        clientId: key('document', entry.sourceId),
        content: entry.content,
        description:
          'Unverified legal-source pilot. Review quality report and source metadata before use.',
        fileId,
        filename: entry.title,
        fileType: CUSTOM_DOCUMENT_FILE_TYPE,
        id: docId,
        knowledgeBaseId: kbId,
        metadata: entry.metadata,
        source: entry.sourceUrl,
        sourceType: 'api',
        title: entry.title,
        totalCharCount: entry.content.length,
        totalLineCount: entry.content.split('\n').length,
        visibility: 'private',
      });
      await tx.insert(knowledgeBaseFiles).values({ ...scope, fileId, knowledgeBaseId: kbId });
      const newChunks = entry.chunks.map((chunk) => ({
        ...scope,
        clientId: key('chunk', chunk.sourceId),
        id: randomUUID(),
        index: chunk.index,
        metadata: chunk.metadata,
        text: chunk.text,
      }));
      await insertInBatches(newChunks, (batch) => tx.insert(chunks).values(batch));
      await insertInBatches(
        newChunks.map((chunk) => ({ ...scope, chunkId: chunk.id, fileId })),
        (batch) => tx.insert(fileChunks).values(batch),
      );
      await insertInBatches(
        newChunks.map((chunk) => ({ ...scope, chunkId: chunk.id, documentId: docId })),
        (batch) => tx.insert(documentChunks).values(batch),
      );
    }
    return { ...(await verify(tx, ownerId, kbId, plan, archivePath)), reused: false };
  });
