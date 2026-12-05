import { createHash } from 'node:crypto';

import {
  type CollectionDiagnostics,
  CollectionDiagnosticsSchema,
  MAX_COLLECTION_COUNT,
  MAX_PROVIDER_ID_LENGTH,
} from '@lobechat/types';
import { z } from 'zod';

const SOURCE_STORE_PREFIX = 'onboarding_understanding:context';
const SOURCE_STORE_TTL_SECONDS = 3 * 24 * 60 * 60;

/** Maximum provider context size accepted by the Understanding source store. */
export const MAX_SOURCE_BRIEF_LENGTH = 64_000;

export interface SessionReference {
  sessionId: string;
  userId: string;
}

export interface ProviderReference extends SessionReference {
  providerId: string;
  revision: number;
}

export interface StoredUnderstandingProviderContext {
  context: string;
  diagnostics: CollectionDiagnostics;
  providerId: string;
  revision: number;
  sourceCount: number;
}

export interface UnderstandingSourceRedisMulti {
  exec: () => Promise<unknown>;
  expire: (key: string, seconds: number) => UnderstandingSourceRedisMulti;
  hset: (key: string, field: string, value: string) => UnderstandingSourceRedisMulti;
}

export interface UnderstandingSourceRedisClient {
  del: (...keys: string[]) => Promise<unknown>;
  hget: (key: string, field: string) => Promise<string | null>;
  multi: () => UnderstandingSourceRedisMulti;
}

const StoredUnderstandingProviderContextSchema = z
  .object({
    context: z.string().max(MAX_SOURCE_BRIEF_LENGTH),
    diagnostics: CollectionDiagnosticsSchema,
    providerId: z.string().trim().min(1).max(MAX_PROVIDER_ID_LENGTH),
    revision: z.number().int().nonnegative().max(MAX_COLLECTION_COUNT),
    sourceCount: z.number().int().nonnegative().max(MAX_COLLECTION_COUNT),
  })
  .strict() satisfies z.ZodType<StoredUnderstandingProviderContext>;

const digestIdentifier = (value: string): string => {
  if (!value || value.length > 512) throw new TypeError('Invalid Understanding source identifier');
  return createHash('sha256').update(value).digest('hex');
};

const sessionKey = ({ sessionId, userId }: SessionReference): string =>
  `${SOURCE_STORE_PREFIX}:{${digestIdentifier(userId)}}:session:${digestIdentifier(sessionId)}`;

const providerField = (providerId: string, revision: number): string =>
  `${z.string().trim().min(1).max(MAX_PROVIDER_ID_LENGTH).parse(providerId)}:${z.number().int().nonnegative().max(MAX_COLLECTION_COUNT).parse(revision)}`;

export const deleteUnderstandingSession = async (
  redis: UnderstandingSourceRedisClient,
  reference: SessionReference,
): Promise<void> => {
  try {
    await redis.del(sessionKey(reference));
  } catch {
    throw new Error('Failed to reset onboarding Understanding provider contexts');
  }
};

export const getUnderstandingProviderContext = async (
  redis: UnderstandingSourceRedisClient,
  reference: ProviderReference,
): Promise<StoredUnderstandingProviderContext | null> => {
  try {
    const field = providerField(reference.providerId, reference.revision);
    const serialized = await redis.hget(sessionKey(reference), field);
    if (!serialized) return null;
    const stored = StoredUnderstandingProviderContextSchema.parse(JSON.parse(serialized));
    if (
      stored.providerId !== reference.providerId ||
      stored.revision !== reference.revision ||
      providerField(stored.providerId, stored.revision) !== field
    ) {
      throw new Error('Stored provider context does not match its reference');
    }
    return stored;
  } catch {
    throw new Error('Failed to read onboarding Understanding provider context');
  }
};

export const putUnderstandingProviderContext = async (
  redis: UnderstandingSourceRedisClient,
  input: SessionReference & StoredUnderstandingProviderContext,
): Promise<void> => {
  try {
    const stored = StoredUnderstandingProviderContextSchema.parse({
      context: input.context,
      diagnostics: input.diagnostics,
      providerId: input.providerId,
      revision: input.revision,
      sourceCount: input.sourceCount,
    });
    const key = sessionKey(input);
    await redis
      .multi()
      .hset(key, providerField(stored.providerId, stored.revision), JSON.stringify(stored))
      .expire(key, SOURCE_STORE_TTL_SECONDS)
      .exec();
  } catch {
    throw new Error('Failed to persist onboarding Understanding provider context');
  }
};
