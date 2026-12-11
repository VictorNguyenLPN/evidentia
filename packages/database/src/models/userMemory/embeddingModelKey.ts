import type { SQLWrapper } from 'drizzle-orm';
import { sql } from 'drizzle-orm';

export const addEmbeddingModelKey = (
  metadata: Record<string, unknown> | null | undefined,
  key: string | undefined,
) => (key ? { ...metadata, embeddingModelKey: key } : (metadata ?? null));

export const updateEmbeddingModelKey = (metadata: SQLWrapper, key?: string) =>
  key === undefined
    ? undefined
    : sql`coalesce(${metadata}, '{}'::jsonb) ||
    jsonb_build_object('embeddingModelKey', ${key}::text)`;

export const matchEmbeddingModelKey = (metadata: SQLWrapper, key?: string) =>
  key === undefined
    ? sql`${metadata}->>'embeddingModelKey' is null`
    : sql`${metadata}->>'embeddingModelKey' = ${key}`;
