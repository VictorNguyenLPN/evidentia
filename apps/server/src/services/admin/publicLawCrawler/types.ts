import type { LegalSection } from '@lobechat/types';
import { z } from 'zod';

export const CRAWLER_EXPORT_SCHEMA_VERSION = 'vbvppl-crawler.export.v1';
export const MAX_IMPORT_PAYLOAD_BYTES = 10 * 1024 * 1024;
export const DEFAULT_ALLOWED_SOURCE_HOSTS = ['vbpl.vn', 'www.vbpl.vn'] as const;

export const legalSectionSchema: z.ZodType<LegalSection> = z.strictObject({
  children: z.array(z.lazy(() => legalSectionSchema)),
  heading: z.string(),
  paragraphs: z.array(z.string()),
});

export const legalDocumentBodySchema = z.strictObject({
  preamble: z.array(z.string()),
  sections: z.array(legalSectionSchema),
});

export const evidentiaDocumentSchema = z.strictObject({
  body: legalDocumentBodySchema,
  effectDate: z.string().nullable(),
  effectStatus: z.string().nullable(),
  id: z.string().min(1),
  identity: z.string(),
  issueDate: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  sourceUrl: z.string().url(),
  title: z.string().min(1),
  warningCount: z.number().int().nonnegative(),
});

export const vbvpplCrawlerErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string(),
  sourceGuid: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
});

export const vbvpplCrawlerWarningSchema = z.object({
  code: z.string().min(1),
  field: z.string().optional(),
  message: z.string(),
  severity: z.enum(['warning', 'error']).default('warning'),
});

export const vbvpplCrawlerEnvelopeSchema = z.object({
  batchId: z.string().min(1).optional(),
  completed: z.boolean(),
  crawler: z
    .object({
      mode: z.string().optional(),
      name: z.string(),
      version: z.string(),
    })
    .optional(),
  documents: z.array(z.unknown()),
  errors: z.array(vbvpplCrawlerErrorSchema).default([]),
  exportedAt: z.string().optional(),
  schemaVersion: z.literal(CRAWLER_EXPORT_SCHEMA_VERSION),
  summary: z
    .object({
      exported: z.number().int().nonnegative().optional(),
      failed: z.number().int().nonnegative().optional(),
      requested: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export const vbvpplCrawlerDocumentSchema = z.object({
  contentFormat: z.string().optional(),
  docContent: z.string().nullable().optional(),
  docIdentity: z.string().nullable().optional(),
  docName: z.string().nullable().optional(),
  docTypeName: z.string().nullable().optional(),
  downloadStatus: z.string().nullable().optional(),
  effectDate: z.string().nullable().optional(),
  effectStatusName: z.string().nullable().optional(),
  expireDate: z.string().nullable().optional(),
  fieldNames: z.array(z.string()).optional(),
  fileSource: z.string().nullable().optional(),
  issueDate: z.string().nullable().optional(),
  jurisdiction: z.string().nullable().optional(),
  majorNames: z.array(z.string()).optional(),
  organNames: z.array(z.string()).optional(),
  provisionVersions: z.array(z.record(z.string(), z.unknown())).optional(),
  relatedDocs: z.array(z.record(z.string(), z.unknown())).optional(),
  scrapedDate: z.string().nullable().optional(),
  signerNames: z.array(z.string()).optional(),
  signerTitleNames: z.array(z.string()).optional(),
  sitemapGroup: z.string().nullable().optional(),
  sitemapIndex: z.string().nullable().optional(),
  sourceGuid: z.string().nullable().optional(),
  validityHistory: z.array(z.record(z.string(), z.unknown())).optional(),
  vbplUrl: z.string().min(1),
  warnings: z.array(vbvpplCrawlerWarningSchema).optional(),
});

export type PublicLawImportErrorCode =
  | 'BATCH_CONFLICT'
  | 'BATCH_HAS_INVALID_ITEMS'
  | 'BATCH_NOT_FOUND'
  | 'INCOMPLETE_CRAWLER_BATCH'
  | 'INVALID_IMPORT_PAYLOAD'
  | 'PAYLOAD_TOO_LARGE'
  | 'PUBLISH_FAILED'
  | 'REVISION_CONFLICT';

export class PublicLawImportError extends Error {
  constructor(
    readonly code: PublicLawImportErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'PublicLawImportError';
  }
}
