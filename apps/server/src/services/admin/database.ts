import { DEFAULT_FILE_EMBEDDING_MODEL_ITEM } from '@lobechat/const';
import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';

import { ADMIN_DATABASE_TABLES } from '@/const/admin';
import { LegalDocumentModel } from '@/database/models/legalDocument';
import type { LobeChatDatabase, Transaction } from '@/database/types';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';
import type {
  AdminDatabaseGraph,
  AdminDatabaseSnapshot,
  AdminDatabaseTable,
  AdminDatabaseTableStats,
  AdminDatabaseVectorIndex,
  AdminGraphCheck,
  AdminLegalEmbeddingCoverage,
  AdminLegalEmbeddingModel,
} from '@/types/adminDatabase';

import { readPublicLawIngestConfig } from './publicLawIngest';

const graphStorage = {
  goals: {
    edges: 'goal_edges',
    nodes: 'goal_nodes',
    sourceColumn: 'source_node_id',
    targetColumn: 'target_node_id',
  },
  memory: {
    edges: 'user_memories_edges',
    nodes: 'user_memories',
    sourceColumn: 'source_memory_id',
    targetColumn: 'target_memory_id',
  },
} as const;

const publicTable = (name: AdminDatabaseTable) => sql`public.${sql.identifier(name)}`;

export const readDatabaseInfo = async (db: LobeChatDatabase) => {
  const { rows } = await db.execute<{
    postgresVersion: string;
    sizeBytes: number | null;
    vectorVersion: string | null;
  }>(sql`
    SELECT current_setting('server_version') AS "postgresVersion",
      (SELECT extversion FROM pg_extension WHERE extname = 'vector') AS "vectorVersion",
      CASE WHEN has_database_privilege(current_database(), 'CONNECT')
        OR pg_has_role('pg_read_all_stats', 'MEMBER')
        THEN pg_database_size(current_database())::double precision END AS "sizeBytes"
  `);
  return rows[0];
};

const readTables = async (
  db: Pick<LobeChatDatabase, 'execute'>,
  tables: readonly AdminDatabaseTable[],
): Promise<AdminDatabaseTableStats[]> => {
  const { rows } = await db.execute<AdminDatabaseTableStats & Record<string, unknown>>(sql`
    SELECT stats.relname AS name,
      stats.n_live_tup::double precision AS "estimatedRows",
      pg_total_relation_size(relation.oid)::double precision AS "sizeBytes",
      to_jsonb(greatest(stats.last_analyze, stats.last_autoanalyze)) #>> '{}' AS "analyzedAt",
      (pg_has_role(relation.relowner, 'USAGE') OR pg_has_role(database.datdba, 'USAGE')
        OR CASE WHEN current_setting('server_version_num')::int >= 170000
          THEN has_table_privilege(relation.oid, 'MAINTAIN') ELSE false END) AS "canAnalyze",
      ARRAY(SELECT DISTINCT format_type(attribute.atttypid, attribute.atttypmod)
        FROM pg_attribute attribute JOIN pg_type type ON type.oid = attribute.atttypid
        WHERE attribute.attrelid = relation.oid AND attribute.attnum > 0
          AND NOT attribute.attisdropped AND type.typname = 'vector'
        ORDER BY 1) AS "vectorTypes"
    FROM pg_stat_user_tables stats
    JOIN pg_class relation ON relation.oid = stats.relid
    JOIN pg_database database ON database.datname = current_database()
    WHERE stats.schemaname = 'public'
      AND stats.relname IN (${sql.join(
        tables.map((name) => sql`${name}`),
        sql`, `,
      )})
    ORDER BY "sizeBytes" DESC, name
  `);
  return rows;
};

export const readAdminVectorIndexes = async (db: LobeChatDatabase) => {
  const { rows } = await db.execute<AdminDatabaseVectorIndex & Record<string, unknown>>(sql`
      SELECT table_relation.relname AS "table", index_relation.relname AS name,
        access.amname AS method, (indexes.indisvalid AND indexes.indisready) AS ready
      FROM pg_index indexes
      JOIN pg_class table_relation ON table_relation.oid = indexes.indrelid
      JOIN pg_namespace schema ON schema.oid = table_relation.relnamespace
      JOIN pg_class index_relation ON index_relation.oid = indexes.indexrelid
      JOIN pg_am access ON access.oid = index_relation.relam
      WHERE schema.nspname = 'public' AND access.amname IN ('hnsw', 'ivfflat')
        AND table_relation.relname IN (${sql.join(
          ADMIN_DATABASE_TABLES.map((name) => sql`${name}`),
          sql`, `,
        )})
      ORDER BY 1, 2
    `);
  return rows;
};

export const readAdminDatabase = async (db: LobeChatDatabase): Promise<AdminDatabaseSnapshot> => {
  const [info, tables, indexes] = await Promise.all([
    readDatabaseInfo(db),
    readTables(db, ADMIN_DATABASE_TABLES),
    readAdminVectorIndexes(db),
  ]);
  return {
    ...info,
    checkedAt: new Date().toISOString(),
    graphs: [
      { edges: graphStorage.memory.edges, kind: 'memory', nodes: graphStorage.memory.nodes },
      { edges: graphStorage.goals.edges, kind: 'goals', nodes: graphStorage.goals.nodes },
    ],
    publicLawIngestConfig: readPublicLawIngestConfig(),
    tables,
    vectorIndexes: indexes,
  };
};

const runBounded = <T>(db: LobeChatDatabase, operation: (tx: Transaction) => Promise<T>) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('lock_timeout', '1000', true),
      set_config('statement_timeout', '10000', true)`);
    return operation(tx);
  });

export const analyzeAdminTable = (db: LobeChatDatabase, table: AdminDatabaseTable) =>
  runBounded(db, async (tx) => {
    const [stats] = await readTables(tx, [table]);
    if (!stats) throw new TRPCError({ code: 'NOT_FOUND' });
    if (!stats.canAnalyze) throw new TRPCError({ code: 'FORBIDDEN' });
    await tx.execute(sql`ANALYZE ${publicTable(table)}`);
  });

export const checkAdminGraph = (db: LobeChatDatabase, graph: AdminDatabaseGraph) =>
  runBounded(db, async (tx): Promise<AdminGraphCheck> => {
    const { edges, nodes, sourceColumn, targetColumn } = graphStorage[graph];
    const sameGoal = graph === 'goals';
    const { rows } = await tx.execute<AdminGraphCheck & Record<string, unknown>>(sql`
      SELECT count(*)::double precision AS "checkedEdges",
        count(*) FILTER (WHERE source.id IS NULL OR target.id IS NULL)::double precision AS "brokenEdges"
      FROM ${publicTable(edges)} edge
      LEFT JOIN ${publicTable(nodes)} source ON source.id = edge.${sql.identifier(sourceColumn)}
        ${sameGoal ? sql`AND source.goal_id = edge.goal_id` : sql``}
      LEFT JOIN ${publicTable(nodes)} target ON target.id = edge.${sql.identifier(targetColumn)}
        ${sameGoal ? sql`AND target.goal_id = edge.goal_id` : sql``}
    `);
    return rows[0];
  });

export const checkAdminVectorCoverage = async (
  db: LobeChatDatabase,
): Promise<AdminLegalEmbeddingCoverage> => {
  const { configurations, ...stats } = await runBounded(db, (tx) =>
    new LegalDocumentModel(tx).getEmbeddingInventory(),
  );
  const recommended =
    (readPublicLawIngestConfig().mode !== 'invalid' &&
      getServerDefaultFilesConfig().embeddingModel) ||
    DEFAULT_FILE_EMBEDDING_MODEL_ITEM;
  const models: AdminLegalEmbeddingModel[] = configurations.map((configuration) => ({
    ...configuration,
    recommended:
      configuration.provider === recommended.provider && configuration.model === recommended.model,
  }));
  if (!models.some((model) => model.recommended)) {
    models.unshift({
      ...recommended,
      dimensions: null,
      documentCount: 0,
      recommended: true,
      vectorCount: 0,
    });
  }
  return { ...stats, models };
};
