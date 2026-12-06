import { describe, expect, it } from 'vitest';

import { PILOT_IDENTITIES, preparePilot, sha256 } from './prepare';

const fixture = () =>
  PILOT_IDENTITIES.map((identity, i) => ({
    chunks: [
      {
        chunk_id: `doc${i}_a1_c1`,
        hierarchy_path: [`Law ${i}`, 'Điều 1', 'Khoản 1'],
        node_type: 'clause',
        provision_id: `leaf${i}`,
        text: `Original text ${i}; preserve whitespace.\nSecond line.`,
        versions: [
          {
            eff_from: '2025-01-01',
            new_content: 'Amendment instructions',
            provision_id: 'ancestor',
            scope: 'DIEU',
          },
        ],
      },
    ],
    doc_identity: identity,
    document_id: `doc${i}`,
    document_title: `Law ${i}`,
    effect_status: 'Còn hiệu lực',
    extra_source_field: 'preserve me',
    provision_versions: {
      ancestor: [
        { eff_from: '2025-01-01', new_content: 'Amendment instructions', provision_id: 'ancestor' },
      ],
    },
    validity_history: [{ effFrom: '2025-01-01', id: `${i}`, status: 'modified' }],
    vbpl_url: `https://vbpl.vn/law-${i}`,
  }));

const run = (
  data = fixture(),
  issues: { code: string; path: string; severity: 'review' | 'error' }[] = [],
) => {
  const source = Buffer.from(JSON.stringify(data));
  return preparePilot(
    source,
    JSON.stringify({ issues, source: { as_of: '2026-12-06', sha256: sha256(source) } }),
  );
};

describe('prepare criminal-law pilot', () => {
  it('preserves source text and unknown metadata without applying inherited amendments', () => {
    const data = fixture();
    const original = structuredClone(data);
    const plan = run(data);
    expect(data).toEqual(original);
    expect(plan.documents).toHaveLength(3);
    for (const [i, doc] of plan.documents.entries()) {
      expect(doc.chunks[0].text).toBe(data[i].chunks[0].text);
      expect(doc.metadata.legal.sourceMetadata.extra_source_field).toBe('preserve me');
      expect(doc.metadata.legal.validityHistory).toEqual(data[i].validity_history);
      expect(doc.content).toContain('PILOT');
      expect(doc.content).toContain(data[i].chunks[0].text);
      expect(doc.metadata.legalImport.embeddingStatus).toBe('not_requested');
    }
  });

  it('deduplicates version payloads while retaining ancestor scope and both source paths', () => {
    const doc = run().documents[0];
    expect(doc.metadata.legal.provisionVersions).toHaveLength(1);
    const event = doc.metadata.legal.provisionVersions[0];
    expect(event.sourcePaths).toEqual([
      '$[0].provision_versions.ancestor[0]',
      '$[0].chunks[0].versions[0]',
    ]);
    expect(doc.chunks[0].metadata.legal.versionRefs[0]).toMatchObject({
      eventKey: event.eventKey,
      scope: 'DIEU',
      targetProvisionId: 'ancestor',
    });
    expect(doc.chunks[0].metadata.legal.provisionId).toBe('leaf0');
  });

  it('assigns warnings to their exact document/chunk boundaries', () => {
    const warnings = [
      { code: 'short', path: '$[0].chunks[0]', severity: 'review' as const },
      { code: 'ancestor', path: '$[0].chunks[0].versions[0]', severity: 'review' as const },
      { code: 'date', path: '$[0]', severity: 'review' as const },
      { code: 'other', path: '$[10].chunks[0]', severity: 'review' as const },
    ];
    const doc = run(fixture(), warnings).documents[0];
    expect(doc.warnings).toHaveLength(3);
    expect(doc.metadata.quality.warningCounts).toEqual({ ancestor: 1, date: 1, short: 1 });
    expect(doc.metadata.quality.warnings).toEqual([warnings[2]]);
    expect(doc.chunks[0].metadata.quality.warnings).toEqual(warnings.slice(0, 2));
    expect(run(fixture(), warnings).documents[1].warnings).toEqual([]);
  });

  it('rejects stale audits and structural errors before preparing an import', () => {
    const source = Buffer.from(JSON.stringify(fixture()));
    expect(() =>
      preparePilot(
        source,
        JSON.stringify({ issues: [], source: { as_of: '2026-12-06', sha256: '0'.repeat(64) } }),
      ),
    ).toThrow('checksum');
    expect(() => run(fixture(), [{ code: 'invalid', path: '$', severity: 'error' }])).toThrow(
      'structural',
    );
  });

  it('rejects missing/ambiguous pilot documents and duplicate source chunks', () => {
    expect(() => run(fixture().slice(0, 2))).toThrow('exactly one');
    expect(() => run([...fixture(), fixture()[0]])).toThrow('exactly one');
    const data = fixture();
    data[0].chunks.push(structuredClone(data[0].chunks[0]));
    expect(() => run(data)).toThrow('Duplicate');
    const other = fixture();
    other[1].chunks[0].chunk_id = other[0].chunks[0].chunk_id;
    expect(() => run(other)).toThrow('Duplicate');
  });

  it('rejects a non-VBPL URL and malformed chunk content', () => {
    const data = fixture();
    data[0].vbpl_url = 'https://example.com/source';
    expect(() => run(data)).toThrow();
    const other = fixture();
    other[0].chunks[0].text = '';
    expect(() => run(other)).toThrow();
  });
});
