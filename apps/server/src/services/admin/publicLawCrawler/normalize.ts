import { createHash } from 'node:crypto';

import type {
  LegalDocumentBody,
  LegalDocumentImportAction,
  LegalDocumentImportSourceKind,
  LegalImportBatchSummary,
  LegalImportCrawlerError,
  LegalImportIssue,
  NormalizedLegalDocumentPayload,
} from '@lobechat/types';

import { parseLegalHtmlToBody } from './htmlParser';
import {
  DEFAULT_ALLOWED_SOURCE_HOSTS,
  evidentiaDocumentSchema,
  MAX_IMPORT_PAYLOAD_BYTES,
  PublicLawImportError,
  vbvpplCrawlerDocumentSchema,
  vbvpplCrawlerEnvelopeSchema,
} from './types';

export interface ParsedImportCandidate {
  documentIdHint: string | null;
  errors: LegalImportIssue[];
  identity: string;
  normalizedDocument: NormalizedLegalDocumentPayload | null;
  position: number;
  semanticSha256: string | null;
  sourceKey: string | null;
  sourceUrl: string | null;
  title: string;
  warnings: LegalImportIssue[];
}

export interface ParsedImportPayload {
  candidates: ParsedImportCandidate[];
  crawlerErrors: LegalImportCrawlerError[];
  payloadSha256: string;
  sourceKind: LegalDocumentImportSourceKind;
  sourceRef: string | null;
}

export interface ClassifiedImportCandidate extends ParsedImportCandidate {
  action: LegalDocumentImportAction;
  changedFields: string[];
  expectedPreviousSha256: string | null;
  targetDocumentId: string | null;
}

export interface ExistingLegalDocumentRow {
  body: LegalDocumentBody;
  effectDate: string | null;
  effectStatus: string | null;
  id: string;
  identity: string;
  issueDate: string | null;
  metadata: Record<string, unknown>;
  sourceSha256: string;
  sourceUrl: string;
  title: string;
  warningCount: number;
}

const UNKNOWN_STATUS_VALUES = new Set(['chưa xác định', 'null', 'none', 'nan', 'unknown', 'n/a']);

export const sha256Hex = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

export const resolveAllowedSourceHosts = (override?: string[]): string[] => {
  if (override?.length) {
    return [...new Set(override.map((host) => host.trim().toLowerCase()).filter(Boolean))];
  }
  const envValue = process.env.PUBLIC_LAW_ALLOWED_SOURCE_HOSTS?.trim();
  if (!envValue) return [...DEFAULT_ALLOWED_SOURCE_HOSTS];
  const parsed = envValue
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length ? [...new Set(parsed)] : [...DEFAULT_ALLOWED_SOURCE_HOSTS];
};

const isPrivateOrLocalHost = (hostname: string) =>
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === '[::1]' ||
  hostname.startsWith('10.') ||
  hostname.startsWith('192.168.') ||
  /^172\.(?:1[6-9]|2\d|3[01])\./u.test(hostname);

export const validateOfficialSourceUrl = (
  rawUrl: string,
  allowedHosts: string[],
): { ok: true; url: string } | { error: LegalImportIssue; ok: false } => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      error: {
        code: 'INVALID_SOURCE_URL',
        field: 'sourceUrl',
        message: `Invalid source URL: ${rawUrl}`,
        severity: 'error',
      },
      ok: false,
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      error: {
        code: 'INVALID_SOURCE_SCHEME',
        field: 'sourceUrl',
        message: `Unsupported URL scheme: ${parsed.protocol}`,
        severity: 'error',
      },
      ok: false,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      error: {
        code: 'SOURCE_URL_CREDENTIALS',
        field: 'sourceUrl',
        message: 'Source URL must not embed credentials.',
        severity: 'error',
      },
      ok: false,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!allowedHosts.includes(host)) {
    return {
      error: {
        code: 'DISALLOWED_SOURCE_HOST',
        field: 'sourceUrl',
        message: `Source host "${host}" is not in the allowed official host list.`,
        severity: 'error',
      },
      ok: false,
    };
  }

  if (isPrivateOrLocalHost(host) && !allowedHosts.includes(host)) {
    return {
      error: {
        code: 'DISALLOWED_PRIVATE_HOST',
        field: 'sourceUrl',
        message: `Private source host "${host}" is not allowed.`,
        severity: 'error',
      },
      ok: false,
    };
  }

  const normalized = parsed.toString().replace(/\/+$/u, '');
  return { ok: true, url: normalized };
};

export const normalizeLegalDate = (
  raw: unknown,
  field: string,
): { value: string | null; warning?: LegalImportIssue } => {
  if (raw === null || raw === undefined) return { value: null };
  const text = String(raw).trim();
  if (!text || UNKNOWN_STATUS_VALUES.has(text.toLowerCase())) {
    return { value: null };
  }

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/u.exec(text);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return { value: `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` };
  }

  const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u.exec(text);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return { value: `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` };
  }

  return {
    value: null,
    warning: {
      code: 'UNPARSED_DATE',
      field,
      message: `Could not normalize date "${text}" for ${field}; kept as unknown.`,
      severity: 'warning',
    },
  };
};

export const extractVbplSourceKey = (sourceUrl: string, sourceGuid?: string | null): string => {
  const cleanGuid = sourceGuid?.trim();
  if (cleanGuid && /^[0-9a-f-]+$/iu.test(cleanGuid)) {
    return `vbpl:${cleanGuid.toLowerCase()}`;
  }
  try {
    const parsed = new URL(sourceUrl);
    if (
      (parsed.hostname.toLowerCase() === 'vbpl.vn' ||
        parsed.hostname.toLowerCase() === 'www.vbpl.vn') &&
      /^\/van-ban\/chi-tiet\//iu.test(parsed.pathname)
    ) {
      const pathWithoutTrailing = parsed.pathname.replace(/\/+$/u, '');
      const match = /(?:\/|--)([0-9a-f-]+)$/iu.exec(pathWithoutTrailing);
      if (match) return `vbpl:${match[1].toLowerCase()}`;
    }
  } catch {
    // Fall through to URL hash
  }
  return `url:${sha256Hex(sourceUrl).slice(0, 24)}`;
};

const extractDocumentType = (metadata: Record<string, unknown>): string | null => {
  const legal = metadata.legal;
  if (!legal || typeof legal !== 'object') return null;
  const sourceMetadata = (legal as Record<string, unknown>).sourceMetadata;
  if (!sourceMetadata || typeof sourceMetadata !== 'object') return null;
  const raw = (sourceMetadata as Record<string, unknown>).document_type;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
};

export interface SemanticDocumentProjection {
  body: LegalDocumentBody;
  documentType: string | null;
  effectDate: string | null;
  effectStatus: string | null;
  identity: string;
  issueDate: string | null;
  sourceUrl: string;
  title: string;
  warningCount: number;
}

export const toSemanticProjection = (
  doc: Pick<
    NormalizedLegalDocumentPayload,
    | 'body'
    | 'effectDate'
    | 'effectStatus'
    | 'identity'
    | 'issueDate'
    | 'metadata'
    | 'sourceUrl'
    | 'title'
    | 'warningCount'
  >,
): SemanticDocumentProjection => ({
  body: doc.body,
  documentType: extractDocumentType(doc.metadata),
  effectDate: doc.effectDate,
  effectStatus: doc.effectStatus,
  identity: doc.identity.normalize('NFC').trim(),
  issueDate: doc.issueDate,
  sourceUrl: doc.sourceUrl.replace(/\/+$/u, ''),
  title: doc.title.normalize('NFC').trim(),
  warningCount: doc.warningCount,
});

/**
 * Computes a deterministic semantic hash excluding volatile crawler timestamps
 * such as `scrapedDate`, `exportedAt`, and `batchId`.
 */
export const computeSemanticSha256 = (
  doc: Pick<
    NormalizedLegalDocumentPayload,
    | 'body'
    | 'effectDate'
    | 'effectStatus'
    | 'identity'
    | 'issueDate'
    | 'metadata'
    | 'sourceUrl'
    | 'title'
    | 'warningCount'
  >,
) => sha256Hex(canonicalJson(toSemanticProjection(doc)));

export const diffSemanticFields = (
  existing: SemanticDocumentProjection,
  candidate: SemanticDocumentProjection,
): string[] => {
  const keys: Array<keyof SemanticDocumentProjection> = [
    'title',
    'identity',
    'issueDate',
    'effectDate',
    'effectStatus',
    'sourceUrl',
    'documentType',
    'body',
    'warningCount',
  ];
  return keys.filter((key) => canonicalJson(existing[key]) !== canonicalJson(candidate[key]));
};

const normalizeNullableStatus = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const cleaned = raw.normalize('NFC').trim();
  if (!cleaned || UNKNOWN_STATUS_VALUES.has(cleaned.toLowerCase())) return null;
  return cleaned;
};

const parseVbvpplDocument = (
  rawDoc: unknown,
  position: number,
  allowedHosts: string[],
  envelopeBatchId?: string,
): ParsedImportCandidate => {
  const parsed = vbvpplCrawlerDocumentSchema.safeParse(rawDoc);
  if (!parsed.success) {
    return {
      documentIdHint: null,
      errors: parsed.error.issues.map((issue) => ({
        code: 'INVALID_CRAWLER_DOCUMENT',
        field: issue.path.join('.') || undefined,
        message: issue.message,
        severity: 'error',
      })),
      identity: '',
      normalizedDocument: null,
      position,
      semanticSha256: null,
      sourceKey: null,
      sourceUrl: null,
      title: '',
      warnings: [],
    };
  }

  const doc = parsed.data;
  const warnings: LegalImportIssue[] = (doc.warnings ?? []).map((w) => ({
    code: w.code,
    field: w.field,
    message: w.message,
    severity: w.severity,
  }));
  const errors: LegalImportIssue[] = [];

  const urlCheck = validateOfficialSourceUrl(doc.vbplUrl, allowedHosts);
  if (!urlCheck.ok) {
    errors.push(urlCheck.error);
  }
  const sourceUrl = urlCheck.ok ? urlCheck.url : doc.vbplUrl.trim();
  const sourceKey = extractVbplSourceKey(sourceUrl, doc.sourceGuid);
  const guidSlug = sourceKey.startsWith('vbpl:')
    ? `vbpl-${sourceKey.slice(5)}`
    : `vbpl-${sha256Hex(sourceUrl).slice(0, 24)}`;

  const title = (doc.docName ?? '').normalize('NFC').trim();
  if (!title) {
    errors.push({
      code: 'TITLE_MISSING',
      field: 'docName',
      message: 'Document title (docName) is required.',
      severity: 'error',
    });
  }

  const identity = (doc.docIdentity ?? '').normalize('NFC').trim();
  if (!identity) {
    warnings.push({
      code: 'IDENTITY_MISSING',
      field: 'docIdentity',
      message: 'Document identity/number is missing; kept as empty string.',
      severity: 'warning',
    });
  }

  const issueDate = normalizeLegalDate(doc.issueDate, 'issueDate');
  const effectDate = normalizeLegalDate(doc.effectDate, 'effectDate');
  const expireDate = normalizeLegalDate(doc.expireDate, 'expireDate');
  if (issueDate.warning) warnings.push(issueDate.warning);
  if (effectDate.warning) warnings.push(effectDate.warning);
  if (expireDate.warning) warnings.push(expireDate.warning);

  const effectStatus = normalizeNullableStatus(doc.effectStatusName);
  const body = parseLegalHtmlToBody(doc.docContent);

  if (
    !body.preamble.length &&
    !body.sections.length &&
    !warnings.some((w) => w.code === 'CONTENT_MISSING' || w.code === 'PDF_SCANNED')
  ) {
    warnings.push({
      code: 'CONTENT_MISSING',
      field: 'docContent',
      message: 'Document has no extracted text body; imported as metadata-only.',
      severity: 'warning',
    });
  }

  if (errors.length) {
    return {
      documentIdHint: guidSlug,
      errors,
      identity,
      normalizedDocument: null,
      position,
      semanticSha256: null,
      sourceKey,
      sourceUrl,
      title,
      warnings,
    };
  }

  const metadata: Record<string, unknown> = {
    legal: {
      ...(doc.provisionVersions?.length ? { provisionVersions: doc.provisionVersions } : {}),
      ...(doc.relatedDocs?.length ? { relatedDocuments: doc.relatedDocs } : {}),
      sourceKey,
      sourceMetadata: {
        ...(doc.docTypeName?.trim() ? { document_type: doc.docTypeName.trim() } : {}),
        ...(doc.fieldNames?.length ? { fields: doc.fieldNames } : {}),
        ...(doc.jurisdiction ? { jurisdiction: doc.jurisdiction } : {}),
        ...(doc.majorNames?.length ? { majors: doc.majorNames } : {}),
        ...(doc.organNames?.length ? { issuer: doc.organNames.join(', '), organs: doc.organNames } : {}),
        ...(doc.signerNames?.length ? { signers: doc.signerNames } : {}),
        ...(doc.signerTitleNames?.length ? { signer_titles: doc.signerTitleNames } : {}),
        ...(doc.sourceGuid ? { source_document_id: doc.sourceGuid } : {}),
        ...(expireDate.value ? { expire_date: expireDate.value } : {}),
        ...(doc.effectStatusName ? { raw_effect_status: doc.effectStatusName } : {}),
      },
      ...(doc.validityHistory?.length ? { validityHistory: doc.validityHistory } : {}),
    },
    legalImport: {
      ...(envelopeBatchId ? { crawlerBatchId: envelopeBatchId } : {}),
      crawlerSchema: 'vbvppl-crawler.export.v1',
      ...(doc.downloadStatus ? { downloadStatus: doc.downloadStatus } : {}),
      ...(doc.fileSource ? { fileSource: doc.fileSource } : {}),
      ...(doc.sitemapGroup ? { sitemapGroup: doc.sitemapGroup } : {}),
      ...(doc.sitemapIndex ? { sitemapIndex: doc.sitemapIndex } : {}),
    },
    quality: {
      verificationStatus: 'unverified',
      warnings,
    },
  };

  const sourceSha256 = sha256Hex(
    canonicalJson({
      body,
      effectDate: effectDate.value,
      effectStatus,
      identity,
      issueDate: issueDate.value,
      sourceKey,
      sourceUrl,
      title,
    }),
  );

  const normalizedDocument: NormalizedLegalDocumentPayload = {
    body,
    effectDate: effectDate.value,
    effectStatus,
    id: guidSlug,
    identity,
    issueDate: issueDate.value,
    metadata,
    sourceSha256,
    sourceUrl,
    title,
    warningCount: warnings.length,
  };

  return {
    documentIdHint: guidSlug,
    errors: [],
    identity,
    normalizedDocument,
    position,
    semanticSha256: computeSemanticSha256(normalizedDocument),
    sourceKey,
    sourceUrl,
    title,
    warnings,
  };
};

const parseEvidentiaDocument = (
  rawDoc: unknown,
  position: number,
  allowedHosts: string[],
): ParsedImportCandidate => {
  const parsed = evidentiaDocumentSchema.safeParse(rawDoc);
  if (!parsed.success) {
    return {
      documentIdHint:
        rawDoc && typeof rawDoc === 'object' && typeof (rawDoc as Record<string, unknown>).id === 'string'
          ? String((rawDoc as Record<string, unknown>).id)
          : null,
      errors: parsed.error.issues.map((issue) => ({
        code: 'INVALID_EVIDENTIA_DOCUMENT',
        field: issue.path.join('.') || undefined,
        message: issue.message,
        severity: 'error',
      })),
      identity: '',
      normalizedDocument: null,
      position,
      semanticSha256: null,
      sourceKey: null,
      sourceUrl: null,
      title: '',
      warnings: [],
    };
  }

  const doc = parsed.data;
  const warnings: LegalImportIssue[] = [];
  const urlCheck = validateOfficialSourceUrl(doc.sourceUrl, allowedHosts);
  const sourceKey = extractVbplSourceKey(
    urlCheck.ok ? urlCheck.url : doc.sourceUrl,
    typeof (doc.metadata.legal as Record<string, unknown> | undefined)?.sourceMetadata === 'object'
      ? String(
          (
            (doc.metadata.legal as Record<string, unknown>).sourceMetadata as Record<string, unknown>
          ).source_document_id ?? '',
        ) || null
      : null,
  );

  if (!urlCheck.ok) {
    return {
      documentIdHint: doc.id,
      errors: [urlCheck.error],
      identity: doc.identity,
      normalizedDocument: null,
      position,
      semanticSha256: null,
      sourceKey,
      sourceUrl: doc.sourceUrl,
      title: doc.title,
      warnings,
    };
  }

  if (!doc.body.preamble.length && !doc.body.sections.length) {
    warnings.push({
      code: 'CONTENT_MISSING',
      field: 'body',
      message: 'Document contains metadata only (no preamble or sections).',
      severity: 'warning',
    });
  }

  const normalizedDocument: NormalizedLegalDocumentPayload = {
    body: doc.body,
    effectDate: doc.effectDate,
    effectStatus: normalizeNullableStatus(doc.effectStatus),
    id: doc.id,
    identity: doc.identity.normalize('NFC').trim(),
    issueDate: doc.issueDate,
    metadata: doc.metadata,
    sourceSha256: doc.sourceSha256,
    sourceUrl: urlCheck.url,
    title: doc.title.normalize('NFC').trim(),
    warningCount: doc.warningCount,
  };

  return {
    documentIdHint: doc.id,
    errors: [],
    identity: normalizedDocument.identity,
    normalizedDocument,
    position,
    semanticSha256: computeSemanticSha256(normalizedDocument),
    sourceKey,
    sourceUrl: urlCheck.url,
    title: normalizedDocument.title,
    warnings,
  };
};

export const parseImportInput = (
  rawInput: unknown,
  options?: { allowedHosts?: string[]; sourceRef?: string | null },
): ParsedImportPayload => {
  const serialized = JSON.stringify(rawInput);
  if (!serialized) {
    throw new PublicLawImportError('INVALID_IMPORT_PAYLOAD', 'Import payload must be valid JSON.');
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_IMPORT_PAYLOAD_BYTES) {
    throw new PublicLawImportError(
      'PAYLOAD_TOO_LARGE',
      `Import payload exceeds ${MAX_IMPORT_PAYLOAD_BYTES} bytes.`,
    );
  }

  const allowedHosts = resolveAllowedSourceHosts(options?.allowedHosts);

  let sourceKind: LegalDocumentImportSourceKind;
  let crawlerErrors: LegalImportCrawlerError[] = [];
  let candidates: ParsedImportCandidate[];
  let sourceRef = options?.sourceRef ?? null;
  let payloadShaSource: unknown;

  if (Array.isArray(rawInput)) {
    if (!rawInput.length) {
      throw new PublicLawImportError(
        'INVALID_IMPORT_PAYLOAD',
        'Evidentia JSON import array must contain at least one document.',
      );
    }
    sourceKind = 'evidentia_json';
    candidates = rawInput.map((item, idx) => parseEvidentiaDocument(item, idx, allowedHosts));
    payloadShaSource = candidates.map((c) => ({
      errors: c.errors,
      id: c.documentIdHint,
      semanticSha256: c.semanticSha256,
      sourceKey: c.sourceKey,
    }));
  } else if (rawInput && typeof rawInput === 'object') {
    const envelopeParsed = vbvpplCrawlerEnvelopeSchema.safeParse(rawInput);
    if (!envelopeParsed.success) {
      throw new PublicLawImportError(
        'INVALID_IMPORT_PAYLOAD',
        'Payload does not match vbvppl-crawler.export.v1 envelope or Evidentia JSON array.',
        { issues: envelopeParsed.error.issues.slice(0, 10) },
      );
    }
    if (!envelopeParsed.data.completed) {
      throw new PublicLawImportError(
        'INCOMPLETE_CRAWLER_BATCH',
        'Crawler export batch is marked incomplete (completed=false); refusing to ingest partial data.',
      );
    }
    sourceKind = 'vbvppl_crawler_v1';
    sourceRef ??= envelopeParsed.data.batchId ?? null;
    crawlerErrors = envelopeParsed.data.errors.map((err) => ({
      code: err.code,
      message: err.message,
      sourceGuid: err.sourceGuid ?? null,
      url: err.url ?? null,
    }));
    candidates = envelopeParsed.data.documents.map((item, idx) =>
      parseVbvpplDocument(item, idx, allowedHosts, envelopeParsed.data.batchId),
    );
    payloadShaSource = {
      crawlerErrors,
      documents: candidates.map((c) => ({
        errors: c.errors,
        semanticSha256: c.semanticSha256,
        sourceKey: c.sourceKey,
      })),
    };
  } else {
    throw new PublicLawImportError(
      'INVALID_IMPORT_PAYLOAD',
      'Import payload must be a vbvppl-crawler.export.v1 object or an Evidentia JSON array.',
    );
  }

  // Flag duplicate target source IDs / source keys inside the same batch
  const seenKeys = new Map<string, number>();
  for (const candidate of candidates) {
    if (candidate.errors.length || !candidate.normalizedDocument) continue;
    const dedupKey = candidate.documentIdHint ?? candidate.sourceKey;
    if (!dedupKey) continue;
    const firstPos = seenKeys.get(dedupKey);
    if (firstPos !== undefined) {
      candidate.errors.push({
        code: 'DUPLICATE_IN_BATCH',
        field: 'id',
        message: `Duplicate document identifier "${dedupKey}" (already seen at position ${firstPos}).`,
        severity: 'error',
      });
      candidate.normalizedDocument = null;
      candidate.semanticSha256 = null;
    } else {
      seenKeys.set(dedupKey, candidate.position);
    }
  }

  return {
    candidates,
    crawlerErrors,
    payloadSha256: sha256Hex(canonicalJson(payloadShaSource)),
    sourceKind,
    sourceRef,
  };
};

export const summarizeCandidates = (
  candidates: ClassifiedImportCandidate[],
  crawlerErrors: LegalImportCrawlerError[],
): LegalImportBatchSummary => ({
  changedCount: candidates.filter((c) => c.action === 'changed').length,
  crawlerErrorCount: crawlerErrors.length,
  invalidCount: candidates.filter((c) => c.action === 'invalid').length,
  newCount: candidates.filter((c) => c.action === 'new').length,
  total: candidates.length,
  unchangedCount: candidates.filter((c) => c.action === 'unchanged').length,
});

export const matchExistingDocument = (
  candidate: ParsedImportCandidate,
  existingRows: ExistingLegalDocumentRow[],
): ExistingLegalDocumentRow | undefined => {
  if (candidate.documentIdHint) {
    const byId = existingRows.find((row) => row.id === candidate.documentIdHint);
    if (byId) return byId;
  }
  if (candidate.sourceUrl) {
    const normUrl = candidate.sourceUrl.replace(/\/+$/u, '');
    const byUrl = existingRows.find((row) => row.sourceUrl.replace(/\/+$/u, '') === normUrl);
    if (byUrl) return byUrl;
  }
  if (candidate.sourceKey) {
    const byKey = existingRows.find((row) => {
      const legal = row.metadata.legal as Record<string, unknown> | undefined;
      if (legal?.sourceKey === candidate.sourceKey) return true;
      const sourceMeta = legal?.sourceMetadata as Record<string, unknown> | undefined;
      const sourceDocId =
        typeof sourceMeta?.source_document_id === 'string'
          ? sourceMeta.source_document_id.trim().toLowerCase()
          : null;
      if (sourceDocId && candidate.sourceKey === `vbpl:${sourceDocId}`) return true;
      return extractVbplSourceKey(row.sourceUrl) === candidate.sourceKey;
    });
    if (byKey) return byKey;
  }
  return undefined;
};

export const classifyCandidates = (
  parsed: ParsedImportPayload,
  existingRows: ExistingLegalDocumentRow[],
): ClassifiedImportCandidate[] =>
  parsed.candidates.map((candidate) => {
    if (candidate.errors.length || !candidate.normalizedDocument || !candidate.semanticSha256) {
      return {
        ...candidate,
        action: 'invalid',
        changedFields: [],
        expectedPreviousSha256: null,
        targetDocumentId: candidate.documentIdHint,
      };
    }

    const existing = matchExistingDocument(candidate, existingRows);
    if (!existing) {
      return {
        ...candidate,
        action: 'new',
        changedFields: [],
        expectedPreviousSha256: null,
        targetDocumentId: candidate.normalizedDocument.id,
      };
    }

    const existingProjection = toSemanticProjection(existing);
    const candidateProjection = toSemanticProjection(candidate.normalizedDocument);
    const changedFields = diffSemanticFields(existingProjection, candidateProjection);
    const expectedPreviousSha256 = computeSemanticSha256(existing);

    return {
      ...candidate,
      action: changedFields.length ? 'changed' : 'unchanged',
      changedFields,
      expectedPreviousSha256,
      targetDocumentId: existing.id,
    };
  });
