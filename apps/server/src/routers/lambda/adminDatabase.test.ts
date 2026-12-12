// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
  userMemories,
  userMemoriesEdges,
  users,
} from '@/database/schemas';

import { adminRouter } from './admin';

const getServerDB = vi.hoisted(() => vi.fn());
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB }));

const recommendedModel = vi.hoisted(() => ({ model: 'configured-model', provider: 'configured' }));
vi.mock('@/server/globalConfig', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getServerDefaultFilesConfig: () => ({ embeddingModel: recommendedModel }),
}));

const adminId = 'admin-database-test-admin';
const memberId = 'admin-database-test-member';
const memoryIds = ['admin-database-test-source', 'admin-database-test-target'];
let db: Awaited<ReturnType<typeof getTestDB>>;

beforeAll(async () => {
  db = await getTestDB();
  getServerDB.mockResolvedValue(db);
  await db.insert(users).values([{ id: adminId, role: 'admin' }, { id: memberId }]);
  await db.insert(userMemories).values(
    memoryIds.map((id) => ({
      id,
      lastAccessedAt: new Date(),
      userId: adminId,
    })),
  );
  await db.insert(userMemoriesEdges).values({
    relation: 'mentions',
    sourceMemoryId: memoryIds[0],
    targetMemoryId: memoryIds[1],
    userId: adminId,
  });
});

afterAll(async () => {
  await db?.delete(users).where(inArray(users.id, [adminId, memberId]));
});

describe('database management', () => {
  it('restricts the inventory and operations to system administrators', async () => {
    const member = adminRouter.createCaller({ userId: memberId });
    await expect(adminRouter.createCaller({}).database()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    await expect(member.database()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(member.analyzeTable({ table: 'users' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(member.checkVectorCoverage()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(member.ingestPublicLawBatch({})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      member.fetchPublicLawEmbeddingModels({ apiKey: 'local-test', provider: 'openai' }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(member.checkGraph({ graph: 'memory' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('reports actual tables, vector types, indexes and graph storage from PostgreSQL', async () => {
    const result = await adminRouter.createCaller({ userId: adminId }).database();
    expect(result.postgresVersion).toMatch(/^\d/);
    expect(result.vectorVersion).toMatch(/^\d/);
    expect(result.tables).toContainEqual(
      expect.objectContaining({ name: 'embeddings', vectorTypes: ['vector(1024)'] }),
    );
    expect(result.vectorIndexes).toContainEqual(
      expect.objectContaining({ method: 'hnsw', ready: true, table: 'user_memories' }),
    );
    expect(result.graphs).toContainEqual({
      edges: 'goal_edges',
      kind: 'goals',
      nodes: 'goal_nodes',
    });
  });

  it('analyzes the selected table and checks real vector and graph data', async () => {
    const admin = adminRouter.createCaller({ userId: adminId });
    await admin.analyzeTable({ table: 'users' });
    const result = await db.execute(sql`SELECT attname FROM pg_stats
      WHERE schemaname = 'public' AND tablename = 'users' AND attname = 'id'`);
    expect(result.rows).toHaveLength(1);
    await expect(admin.checkGraph({ graph: 'memory' })).resolves.toEqual({
      brokenEdges: 0,
      checkedEdges: 1,
    });
  });

  it('reports the configured Public Laws embedding model even before any vectors are stored', async () => {
    const admin = adminRouter.createCaller({ userId: adminId });
    await expect(admin.checkVectorCoverage()).resolves.toMatchObject({
      models: [
        {
          ...recommendedModel,
          dimensions: null,
          documentCount: 0,
          recommended: true,
          vectorCount: 0,
        },
      ],
      vectorCount: 0,
    });
  });

  it('keeps providers with the same model name separate and marks the configured provider', async () => {
    const id = 'admin-database-test-law';
    await db.insert(legalDocuments).values({
      body: { preamble: ['Test text'], sections: [] },
      id,
      identity: id,
      metadata: {},
      sourceSha256: 'a'.repeat(64),
      sourceUrl: 'https://example.test/law',
      title: 'Test law',
      warningCount: 0,
    });
    try {
      await db.insert(legalDocumentChunks).values({
        documentId: id,
        id,
        index: 0,
        metadata: {},
        text: 'Test text',
      });
      await db.insert(legalDocumentEmbeddings).values([
        { ...recommendedModel, chunkId: id, embedding: [1, 2] },
        { ...recommendedModel, chunkId: id, embedding: [1, 2, 3], provider: 'other' },
      ]);

      const admin = adminRouter.createCaller({ userId: adminId });
      await expect(admin.checkVectorCoverage()).resolves.toMatchObject({
        documentCount: 1,
        eligibleDocumentCount: 1,
        models: [
          {
            ...recommendedModel,
            dimensions: 2,
            documentCount: 1,
            recommended: true,
            vectorCount: 1,
          },
          {
            ...recommendedModel,
            dimensions: 3,
            documentCount: 1,
            provider: 'other',
            recommended: false,
            vectorCount: 1,
          },
        ],
        vectorCount: 2,
      });
    } finally {
      await db.delete(legalDocuments).where(inArray(legalDocuments.id, [id]));
    }
  });
});
