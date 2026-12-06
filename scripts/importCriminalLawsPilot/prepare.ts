import { createHash } from 'node:crypto';

import { z } from 'zod';

import {
  buildLegalDocumentBody,
  legalDocumentMarkdown,
} from '../../packages/utils/src/legalDocument';

export const PILOT_IDENTITIES = ['100/2015/QH13', '12/2017/QH14', '86/2025/QH15'];
export const PILOT_KEY = 'central-criminal-laws-pilot-v1';
export const PILOT_NAME = 'Central Criminal Laws — Pilot (no embeddings)';

export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

const warningSchema = z
  .object({
    code: z.string(),
    path: z.string(),
    severity: z.enum(['review', 'error']),
  })
  .passthrough();
const versionSchema = z.record(z.string(), z.unknown());
const chunkSchema = z
  .object({
    chunk_id: z.string().min(1),
    hierarchy_path: z.array(z.string().min(1)).min(1),
    node_type: z.enum(['article', 'clause', 'point', 'document']),
    provision_id: z.string().optional(),
    text: z.string().min(1),
    versions: z.array(versionSchema).optional(),
  })
  .passthrough();
const documentSchema = z
  .object({
    chunks: z.array(chunkSchema).min(1),
    doc_identity: z.string(),
    document_id: z.string().min(1),
    document_title: z.string().min(1),
    effect_status: z.string().nullable(),
    provision_versions: z.record(z.string(), z.array(versionSchema)).optional(),
    validity_history: z.array(z.record(z.string(), z.unknown())).min(1),
    vbpl_url: z.url().refine((value) => new URL(value).hostname === 'vbpl.vn'),
  })
  .passthrough();

export type QualityWarning = z.infer<typeof warningSchema>;

const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

export const countWarnings = (warnings: QualityWarning[]) => {
  const counts: Record<string, number> = {};
  for (const warning of warnings) counts[warning.code] = (counts[warning.code] ?? 0) + 1;
  return counts;
};

const under = (path: string, parent: string) => path === parent || path.startsWith(`${parent}.`);

export const preparePilot = (source: Buffer, auditInput: string) => {
  const sourceSha256 = sha256(source);
  const audit = z
    .object({
      issues: z.array(warningSchema),
      source: z.object({ as_of: z.string(), sha256: z.string().length(64) }),
    })
    .parse(JSON.parse(auditInput));
  if (audit.source.sha256 !== sourceSha256) throw new Error('Audit checksum does not match source');
  if (audit.issues.some((issue) => issue.severity === 'error'))
    throw new Error('Source audit contains structural errors');
  const all = z
    .array(z.object({ doc_identity: z.string() }).passthrough())
    .parse(JSON.parse(source.toString('utf8')));
  const selected = PILOT_IDENTITIES.map((identity) => {
    const matches = all
      .map((doc, index) => ({ doc, index }))
      .filter(({ doc }) => doc.doc_identity === identity);
    if (matches.length !== 1)
      throw new Error(`Expected exactly one source document for ${identity}`);
    const { doc: input, index } = matches[0];
    const doc = documentSchema.parse(input);
    const path = `$[${index}]`;
    const warnings = audit.issues.filter((issue) => under(issue.path, path));
    const events = new Map<
      string,
      { eventKey: string; sourcePaths: string[]; sourcePayload: Record<string, unknown> }
    >();
    const registerVersion = (version: Record<string, unknown>, sourcePath: string) => {
      const { scope: _scope, ...payload } = version;
      const eventKey = sha256(`${doc.document_id}:${canonical(payload)}`);
      const existing = events.get(eventKey);
      if (existing) existing.sourcePaths.push(sourcePath);
      else events.set(eventKey, { eventKey, sourcePaths: [sourcePath], sourcePayload: payload });
      return {
        eventKey,
        scope: version.scope ?? null,
        sourceJsonPath: sourcePath,
        targetProvisionId: version.provision_id ?? null,
      };
    };
    for (const [id, versions] of Object.entries(doc.provision_versions ?? {})) {
      versions.forEach((version, i) =>
        registerVersion(version, `${path}.provision_versions.${id}[${i}]`),
      );
    }
    const chunkIds = new Set<string>();
    const chunks = doc.chunks.map((chunk, i) => {
      if (chunkIds.has(chunk.chunk_id)) throw new Error('Duplicate source chunk ID');
      chunkIds.add(chunk.chunk_id);
      const chunkPath = `${path}.chunks[${i}]`;
      const { text, versions, ...sourceMetadata } = chunk;
      return {
        index: i,
        metadata: {
          legal: {
            hierarchyPath: chunk.hierarchy_path,
            nodeType: chunk.node_type,
            provisionId: chunk.provision_id ?? null,
            sourceChunkId: chunk.chunk_id,
            sourceMetadata,
            versionRefs: (versions ?? []).map((version, j) =>
              registerVersion(version, `${chunkPath}.versions[${j}]`),
            ),
          },
          legalImport: {
            dataset: PILOT_KEY,
            embeddingStatus: 'not_requested',
            sourceJsonPath: chunkPath,
            sourceSha256,
          },
          quality: {
            verificationStatus: 'unverified',
            warnings: warnings.filter((issue) => under(issue.path, chunkPath)),
          },
        },
        sourceId: chunk.chunk_id,
        text,
      };
    });
    const { chunks: _chunks, provision_versions: _versions, ...sourceMetadata } = doc;
    const warningCounts = countWarnings(warnings);
    const content = [
      '> PILOT — unverified source; reconstructed from supplied chunks. This is not a verified consolidated current-law text. No embeddings requested.',
      `> Quality review observations: ${warnings.length}. See the pilot quality report in this Knowledge Base.`,
      `# ${doc.document_title}`,
      legalDocumentMarkdown(buildLegalDocumentBody(doc.chunks)),
    ].join('\n\n');
    return {
      chunks,
      content,
      identity: doc.doc_identity,
      metadata: {
        legal: {
          provisionVersions: [...events.values()],
          sourceDocumentId: doc.document_id,
          sourceMetadata,
          sourceUrl: doc.vbpl_url,
          validityHistory: doc.validity_history,
        },
        legalImport: {
          completeness: 'unverified',
          contentRepresentation: 'reconstructed_from_chunks',
          dataset: PILOT_KEY,
          embeddingStatus: 'not_requested',
          sourceJsonPath: path,
          sourceSha256,
        },
        quality: {
          auditAsOf: audit.source.as_of,
          verificationStatus: 'unverified',
          warningCounts,
          warnings: warnings.filter((issue) => !issue.path.startsWith(`${path}.chunks[`)),
        },
      },
      sourceId: doc.document_id,
      sourceIndex: index,
      sourceUrl: doc.vbpl_url,
      title: doc.document_title,
      warnings,
    };
  });
  if (new Set(selected.map((doc) => doc.sourceId)).size !== selected.length)
    throw new Error('Duplicate source document ID');
  const allChunkIds = selected.flatMap((doc) => doc.chunks.map((chunk) => chunk.sourceId));
  if (new Set(allChunkIds).size !== allChunkIds.length)
    throw new Error('Duplicate chunk ID across documents');
  return { documents: selected, sourceSha256 };
};

export type PilotPlan = ReturnType<typeof preparePilot>;
