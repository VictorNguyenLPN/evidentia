// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  classifyCandidates,
  computeSemanticSha256,
  normalizeLegalDate,
  parseImportInput,
  validateOfficialSourceUrl,
} from './normalize';
import { PublicLawImportError } from './types';

const readJson = (filePath: string) => JSON.parse(readFileSync(filePath, 'utf8')) as unknown;

describe('publicLawCrawler normalize', () => {
  it('normalizes real vbvppl-crawler.export.v1 output for Luật 20/2023/QH15 matching handoff sample', () => {
    const crawlerExport = readJson(
      path.join(__dirname, '__fixtures__', 'vbpl-luat-20-2023-qh15.crawler-export.json'),
    );
    const handoffSample = readJson(
      path.join(
        process.cwd(),
        'public-document-crawler-handoff',
        'fixtures',
        'luat-giao-dich-dien-tu-20-2023-qh15.sample.json',
      ),
    ) as Array<{ effectDate: string; identity: string; issueDate: string }>;

    const parsed = parseImportInput(crawlerExport);
    expect(parsed.sourceKind).toBe('vbvppl_crawler_v1');
    expect(parsed.sourceRef).toBe('fixture-luat-20-2023-qh15');
    expect(parsed.candidates).toHaveLength(1);

    const candidate = parsed.candidates[0];
    expect(candidate.errors).toEqual([]);
    const doc = candidate.normalizedDocument!;
    expect(doc.id).toBe('vbpl-165913');
    expect(doc.identity).toBe(handoffSample[0].identity);
    expect(doc.issueDate).toBe(handoffSample[0].issueDate);
    expect(doc.effectDate).toBe(handoffSample[0].effectDate);
    expect(doc.effectStatus).toBeNull();
    expect(doc.body.sections[0].heading).toBe('Chương I. QUY ĐỊNH CHUNG');
    expect(doc.body.sections[0].children[0].heading).toBe('Điều 1. Phạm vi điều chỉnh');
    expect(doc.body.sections[0].children[0].children[0].heading).toBe('Khoản 1');
    expect(JSON.stringify(doc.body)).not.toContain('__xss');
    expect(JSON.stringify(doc.body)).not.toContain('Xem lịch sử');
    expect(
      ((doc.metadata.legal as Record<string, unknown>).sourceMetadata as Record<string, unknown>)
        .raw_effect_status,
    ).toBe('Chưa xác định');
  });

  it('keeps semantic hash identical across volatile scrapedDate and batchId changes', () => {
    const base = readJson(
      path.join(__dirname, '__fixtures__', 'vbpl-luat-20-2023-qh15.crawler-export.json'),
    ) as { batchId: string; documents: Array<Record<string, unknown>>; exportedAt: string };

    const copy = structuredClone(base);
    copy.batchId = 'different-batch-999';
    copy.exportedAt = '2027-01-01T00:00:00Z';
    copy.documents[0].scrapedDate = '2027-01-01T00:00:00Z';

    const first = parseImportInput(base).candidates[0].normalizedDocument!;
    const second = parseImportInput(copy).candidates[0].normalizedDocument!;
    expect(computeSemanticSha256(first)).toBe(computeSemanticSha256(second));

    const classified = classifyCandidates(parseImportInput(copy), [first]);
    expect(classified[0].action).toBe('unchanged');
    expect(classified[0].changedFields).toEqual([]);
  });

  it('accepts full Evidentia fixture thong-tu-02-2026-tt-bng.full.json', () => {
    const raw = readJson(
      path.join(
        process.cwd(),
        'public-document-crawler-handoff',
        'fixtures',
        'thong-tu-02-2026-tt-bng.full.json',
      ),
    );
    const parsed = parseImportInput(raw);
    expect(parsed.sourceKind).toBe('evidentia_json');
    expect(parsed.candidates).toHaveLength(1);
    expect(parsed.candidates[0].errors).toEqual([]);
    expect(parsed.candidates[0].normalizedDocument?.identity).toBe('02/2026/TT-BNG');
  });

  it('rejects incomplete crawler batches (completed=false)', () => {
    expect(() =>
      parseImportInput({
        completed: false,
        documents: [],
        errors: [],
        schemaVersion: 'vbvppl-crawler.export.v1',
      }),
    ).toThrowError(PublicLawImportError);
  });

  it('rejects disallowed hosts, javascript URLs, credentials, and localhost', () => {
    const hosts = ['vbpl.vn', 'www.vbpl.vn'];
    expect(validateOfficialSourceUrl('https://vbpl.vn/van-ban/chi-tiet/a--1', hosts).ok).toBe(true);
    expect(validateOfficialSourceUrl('https://evil.example/a--1', hosts).ok).toBe(false);
    expect(validateOfficialSourceUrl('javascript:alert(1)', hosts).ok).toBe(false);
    expect(validateOfficialSourceUrl('https://u:p@vbpl.vn/van-ban/chi-tiet/a--1', hosts).ok).toBe(
      false,
    );
    expect(validateOfficialSourceUrl('http://localhost:8000/a', hosts).ok).toBe(false);
  });

  it('flags invalid items and duplicate documents within the same batch', () => {
    const parsed = parseImportInput({
      completed: true,
      documents: [
        {
          docContent: '<p>Điều 1. A</p>',
          docIdentity: '1/2025/QH15',
          docName: 'Luật 1',
          sourceGuid: '100',
          vbplUrl: 'https://vbpl.vn/van-ban/chi-tiet/luat-1--100',
        },
        {
          docContent: '<p>Điều 1. Duplicate</p>',
          docIdentity: '1/2025/QH15',
          docName: 'Luật 1 Duplicate',
          sourceGuid: '100',
          vbplUrl: 'https://vbpl.vn/van-ban/chi-tiet/luat-1--100',
        },
        {
          docContent: '',
          docIdentity: '2/2025/QH15',
          docName: 'Bad host',
          sourceGuid: '200',
          vbplUrl: 'https://evil.example/doc--200',
        },
      ],
      errors: [],
      schemaVersion: 'vbvppl-crawler.export.v1',
    });

    expect(parsed.candidates[0].errors).toEqual([]);
    expect(parsed.candidates[1].errors[0].code).toBe('DUPLICATE_IN_BATCH');
    expect(parsed.candidates[2].errors[0].code).toBe('DISALLOWED_SOURCE_HOST');
  });

  it('normalizes dates and preserves unknown/unparseable dates as null with warning', () => {
    expect(normalizeLegalDate('22/06/2023', 'issueDate')).toEqual({ value: '2023-06-22' });
    expect(normalizeLegalDate('2024-07-01T00:00:00Z', 'effectDate')).toEqual({
      value: '2024-07-01',
    });
    expect(normalizeLegalDate('Chưa xác định', 'effectDate')).toEqual({ value: null });
    const bad = normalizeLegalDate('not-a-date', 'issueDate');
    expect(bad.value).toBeNull();
    expect(bad.warning?.code).toBe('UNPARSED_DATE');
  });
});
