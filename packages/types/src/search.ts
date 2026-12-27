import { z } from 'zod';

export type SearchMode = 'off' | 'auto' | 'on';

export enum ModelSearchImplement {
  /**
   * Model has built-in search functionality
   * Similar to search modes of models like Jina, PPLX, transparent to the caller
   */
  Internal = 'internal',
  /**
   * Uses parameter toggle approach, e.g. Qwen, Google, OpenRouter, search results in
   */
  Params = 'params',
  /**
   * Uses tool calling approach
   */
  Tool = 'tool',
}

export interface CitationItem {
  favicon?: string;
  id?: string;
  title?: string;
  url: string;
}

export interface ImageCitationItem {
  domain?: string;
  imageUri?: string;
  sourceUri?: string;
  title?: string;
}

const PublicLawSourceSchema = z.object({
  documentId: z.string(),
  identity: z.string(),
  title: z.string(),
});

const PublicLawReferenceSchema = PublicLawSourceSchema.extend({
  articlePath: z.array(z.string()).min(1).optional(),
  attachment: z
    .object({
      index: z.number().int().positive(),
      startLine: z.number().int().positive(),
      endLine: z.number().int().positive(),
    })
    .optional(),
  chunkId: z.string().optional(),
  documentUpdatedAt: z.string().optional(),
  excerpts: z.array(z.string()).min(1),
  hierarchyPath: z.array(z.string()).min(1).optional(),
  number: z.number().int().positive(),
});

export type PublicLawReference = z.infer<typeof PublicLawReferenceSchema>;

export const PUBLIC_LAW_DECISION_EXPLANATION_MAX_LENGTH = 500;

const WebSearchActivitySchema = z.object({
  choice: z.enum(['chat', 'declined', 'once', 'remembered']),
  query: z.string(),
  reason: z.string().optional(),
  scope: z.string().optional(),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
  status: z.enum(['declined', 'empty', 'failed', 'found']),
});

export type WebSearchActivity = z.infer<typeof WebSearchActivitySchema>;

const PublicLawProcessingCandidateSchema = PublicLawSourceSchema.extend({
  chunkId: z.string(),
  hierarchyPath: z.array(z.string()).optional(),
});

export type PublicLawProcessingCandidate = z.infer<typeof PublicLawProcessingCandidateSchema>;

const PublicLawProcessingStepSchema = z.object({
  candidates: z.array(z.object({ chunkId: z.string() })).optional(),
  count: z.number().int().nonnegative().optional(),
  documents: z.array(PublicLawSourceSchema.pick({ documentId: true, title: true })).optional(),
  kind: z.enum(['attachment', 'decision', 'dense', 'bm25', 'hybrid', 'exact', 'graph', 'selected']),
  status: z.enum(['found', 'empty', 'unavailable', 'failed']),
});

export type PublicLawProcessingStep = z.infer<typeof PublicLawProcessingStepSchema>;

export const PublicLawSearchSchema = z.object({
  amendmentLookup: z
    .object({
      changes: z.array(
        z.object({
          affectedDocumentId: z.string(),
          affectedIdentity: z.string(),
          affectedProvision: z.string(),
          amendingDocument: PublicLawSourceSchema.extend({ sourceUrl: z.url() }),
          effectiveFrom: z.iso.date(),
          referenceNumber: z.number().int().positive(),
          relationLabel: z.string(),
        }),
      ),
      status: z.enum(['found', 'unavailable', 'unverified']),
    })
    .optional(),
  attachmentAssessment: z.enum(['sufficient', 'insufficient', 'unknown']).optional(),
  decisionExplanation: z.string().min(1).max(PUBLIC_LAW_DECISION_EXPLANATION_MAX_LENGTH).optional(),
  processingCandidates: z.array(PublicLawProcessingCandidateSchema).optional(),
  processingSteps: z.array(PublicLawProcessingStepSchema).optional(),
  references: z.array(PublicLawReferenceSchema).optional(),
  sources: z.array(PublicLawSourceSchema).optional(),
  status: z.enum(['skipped', 'unavailable', 'failed', 'empty', 'found']),
  webActivity: WebSearchActivitySchema.optional(),
  webDecision: z
    .object({
      explanation: z.string().min(1).max(PUBLIC_LAW_DECISION_EXPLANATION_MAX_LENGTH).optional(),
      selected: z.boolean(),
    })
    .optional(),
});

export type PublicLawSearch = z.infer<typeof PublicLawSearchSchema>;

export interface GroundingSearch {
  citations?: CitationItem[];
  imageResults?: ImageCitationItem[];
  imageSearchQueries?: string[];
  publicLaw?: PublicLawSearch;
  searchQueries?: string[];
}

export const ImageCitationItemSchema = z.object({
  domain: z.string().optional(),
  imageUri: z.string().optional(),
  sourceUri: z.string().optional(),
  title: z.string().optional(),
});

export const GroundingSearchSchema = z.object({
  citations: z
    .array(
      z.object({
        favicon: z.string().optional(),
        id: z.string().optional(),
        title: z.string().optional(),
        url: z.string(),
      }),
    )
    .optional(),
  imageResults: z.array(ImageCitationItemSchema).optional(),
  imageSearchQueries: z.array(z.string()).optional(),
  publicLaw: PublicLawSearchSchema.optional(),
  searchQueries: z.array(z.string()).optional(),
});
