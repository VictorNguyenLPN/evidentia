// @vitest-environment node
import { HOLISTIC_CHECK_TITLE } from '@lobechat/const/verify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { fileCheckDispute } from './dispute';

const mocks = vi.hoisted(() => ({
  evidence: vi.fn(),
  generate: vi.fn(),
  listByAcceptance: vi.fn(),
  listByRuns: vi.fn(),
  run: vi.fn(),
  runById: vi.fn(),
  findResult: vi.fn(),
  write: vi.fn(),
  upsert: vi.fn(),
}));
vi.mock('@/database/models/verifyRun', () => ({
  VerifyRunModel: vi.fn(function () {
    return {
      findById: mocks.runById,
      findByOperation: mocks.run,
      listByAcceptance: mocks.listByAcceptance,
    };
  }),
}));
vi.mock('@/database/models/verifyCheckResult', () => ({
  VerifyCheckResultModel: vi.fn(function () {
    return {
      findById: mocks.findResult,
      listByRuns: mocks.listByRuns,
      upsertByCheckItem: mocks.upsert,
      writeDisputeIfOpen: mocks.write,
    };
  }),
}));
vi.mock('@/database/models/verifyEvidence', () => ({
  VerifyEvidenceModel: vi.fn(function () {
    return { listByCheckResult: mocks.evidence };
  }),
}));
vi.mock('@/server/services/aiGeneration', () => ({
  AiGenerationService: vi.fn(function () {
    return { generateObject: mocks.generate };
  }),
}));
const db = {} as LobeChatDatabase;
const item = {
  id: 'c2',
  index: 1,
  required: true,
  sourceCriterionId: 'crit-2',
  title: 'Exports a PDF',
  verifierType: 'agent',
};
const file = (params: Partial<Parameters<typeof fileCheckDispute>[2]> = {}) =>
  fileCheckDispute(
    db,
    'u1',
    {
      checkItemId: 'c2',
      kind: 'invalid_criterion',
      reason: 'The requirement only asks for an on-screen report; PDF export is never mentioned.',
      runOperationId: 'op1',
      ...params,
    },
    'w1',
  );
const savedDispute = () => mocks.write.mock.calls.at(-1)?.[1];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.run.mockResolvedValue({
    acceptanceId: 'a1',
    id: 'r2',
    plan: [{ ...item, id: 'c1', index: 0, title: 'Shows the report' }, item],
  });
  mocks.upsert.mockResolvedValue({ id: 'res2', metadata: { visualization: 'kept' } });
  mocks.write.mockResolvedValue({ id: 'res2' });
  mocks.runById.mockImplementation(async () => mocks.run());
  mocks.listByAcceptance.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
  mocks.listByRuns.mockResolvedValue([]);
  mocks.evidence.mockResolvedValue([{ id: 'e1' }]);
});

describe('fileCheckDispute — invalid criterion', () => {
  it('records the criterion dispute for the owner without calling a model', async () => {
    const result = await file();

    expect(result).toMatchObject({ success: true });
    expect(result.message).toContain('The owner can review');
    expect(savedDispute()).toMatchObject({ kind: 'invalid_criterion' });
    expect(savedDispute()).not.toHaveProperty('arbitration');
    expect(mocks.write).toHaveBeenCalledOnce();
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  /**
   * A builder that lost a ruling must not re-roll the panel every attempt until
   * one nondeterministic vote goes its way.
   */
  it('refuses a second dispute of a check a panel already overruled', async () => {
    mocks.listByRuns.mockResolvedValue([
      {
        checkItemTitle: 'Exports a PDF',
        id: 'res1',
        metadata: { dispute: { arbitration: { outcome: 'overruled' }, kind: 'invalid_criterion' } },
        sourceCriterionId: 'crit-2',
      },
    ]);

    expect(await file()).toMatchObject({ error: 'ALREADY_RULED', success: false });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it('carries an earlier upheld ruling to this round without asking again', async () => {
    const upheld = { decidedAt: 'then', outcome: 'upheld', votes: [] };
    mocks.listByRuns.mockResolvedValue([
      {
        checkItemTitle: 'Exports a PDF',
        id: 'res1',
        metadata: { dispute: { arbitration: upheld, kind: 'invalid_criterion' } },
        sourceCriterionId: 'crit-2',
      },
    ]);

    expect(await file()).toMatchObject({ success: true });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(savedDispute().arbitration).toEqual(upheld);
  });

  it('never waives the whole-delivery check', async () => {
    mocks.run.mockResolvedValue({
      acceptanceId: 'a1',
      id: 'r2',
      plan: [{ ...item, title: HOLISTIC_CHECK_TITLE }],
    });

    expect(await file()).toMatchObject({ error: 'HOLISTIC_CHECK', success: false });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('rejects a check id outside the round', async () => {
    expect(await file({ checkItemId: 'nope' })).toMatchObject({ error: 'UNKNOWN_CRITERION' });
  });
});

describe('fileCheckDispute — guards', () => {
  /**
   * Regression: a dispute upheld after the round settled only rewrote metadata;
   * the run, the Acceptance and the already-driven Task stayed failed.
   */
  it.each(['passed', 'failed', 'errored', 'repairing', 'delivered'])(
    'refuses a dispute once the round is %s',
    async (status) => {
      mocks.run.mockResolvedValue({ acceptanceId: 'a1', id: 'r2', plan: [item], status });

      expect(await file()).toMatchObject({ error: 'ROUND_SETTLED', success: false });
      expect(mocks.write).not.toHaveBeenCalled();
      expect(mocks.generate).not.toHaveBeenCalled();
    },
  );

  it('refuses a dispute on a round a person already decided', async () => {
    mocks.run.mockResolvedValue({
      acceptanceId: 'a1',
      id: 'r2',
      plan: [item],
      status: 'verifying',
      userDecision: 'accept',
    });

    expect(await file()).toMatchObject({ error: 'ROUND_SETTLED', success: false });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('reports a round that settled before the guarded write', async () => {
    mocks.write.mockResolvedValueOnce(undefined);
    mocks.runById.mockResolvedValue({ id: 'r2', status: 'failed' });

    expect(await file()).toMatchObject({ error: 'ROUND_SETTLED', success: false });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('accepts a dispute while the round is still being worked on or judged', async () => {
    mocks.run.mockResolvedValue({
      acceptanceId: 'a1',
      id: 'r2',
      plan: [item],
      status: 'verifying',
    });

    expect(await file()).toMatchObject({ success: true });
  });

  /**
   * Regression: two concurrent filings both read an open dispute, each ran its
   * own panel, and the last write could reverse the first ruling.
   */
  it('does not roll a second panel while another filing holds the check', async () => {
    mocks.write.mockResolvedValueOnce(undefined);
    mocks.findResult.mockResolvedValue({
      id: 'res2',
      metadata: {
        dispute: {
          arbitratingSince: 'now',
          filedAt: 'now',
          kind: 'invalid_criterion',
          reason: 'x',
        },
      },
    });

    expect(await file()).toMatchObject({ error: 'ARBITRATION_IN_PROGRESS', success: false });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  /**
   * Regression: flow nodes reusing one criterion asset shared its
   * sourceCriterionId, so one branch's ruling waived or blocked another branch.
   */
  it('keeps rulings of other flow occurrences of the same criterion apart', async () => {
    const node = (id: string, nodeId: string) => ({
      ...item,
      id,
      sourceFlowNode: { flowId: 'f1', nodeId },
    });
    mocks.run.mockResolvedValue({ acceptanceId: 'a1', id: 'r2', plan: [node('c2', 'b')] });
    mocks.listByAcceptance.mockResolvedValue([
      { id: 'r1', plan: [node('c1', 'a')] },
      { id: 'r2', plan: [node('c2', 'b')] },
    ]);
    mocks.listByRuns.mockResolvedValue([
      {
        checkItemId: 'c1',
        checkItemTitle: 'Exports a PDF',
        id: 'res1',
        metadata: { dispute: { arbitration: { outcome: 'overruled' }, kind: 'invalid_criterion' } },
        sourceCriterionId: 'crit-2',
        verifyRunId: 'r1',
      },
    ]);

    // Branch a's ruling does not bind branch b.
    expect(await file()).toMatchObject({ success: true });
    expect(savedDispute()).not.toHaveProperty('arbitration');
  });

  it('still carries a ruling to the same flow occurrence in a later round', async () => {
    const node = { ...item, id: 'c2', sourceFlowNode: { flowId: 'f1', nodeId: 'b' } };
    mocks.run.mockResolvedValue({ acceptanceId: 'a1', id: 'r2', plan: [node] });
    mocks.listByAcceptance.mockResolvedValue([
      { id: 'r1', plan: [node] },
      { id: 'r2', plan: [node] },
    ]);
    mocks.listByRuns.mockResolvedValue([
      {
        checkItemId: 'c2',
        id: 'res1',
        metadata: { dispute: { arbitration: { outcome: 'overruled' }, kind: 'invalid_criterion' } },
        verifyRunId: 'r1',
      },
    ]);

    expect(await file()).toMatchObject({ error: 'ALREADY_RULED' });
    expect(mocks.generate).not.toHaveBeenCalled();
  });
});

describe('fileCheckDispute — check identity', () => {
  /**
   * Regression: two checks without provenance that shared a title shared a
   * ruling, so one sibling's ruling waived or blocked the other.
   */
  it('keeps same-titled checks without provenance apart', async () => {
    const bare = { ...item, sourceCriterionId: undefined };
    mocks.run.mockResolvedValue({
      acceptanceId: 'a1',
      id: 'r2',
      plan: [{ ...bare, id: 'c1' }, bare],
    });
    mocks.listByAcceptance.mockResolvedValue([{ id: 'r2', plan: [{ ...bare, id: 'c1' }, bare] }]);
    mocks.listByRuns.mockResolvedValue([
      {
        checkItemId: 'c1',
        checkItemTitle: 'Exports a PDF',
        id: 'res1',
        metadata: { dispute: { arbitration: { outcome: 'overruled' }, kind: 'invalid_criterion' } },
        verifyRunId: 'r2',
      },
    ]);

    expect(await file()).toMatchObject({ success: true });
    expect(savedDispute()).not.toHaveProperty('arbitration');
  });
});

describe('fileCheckDispute — missed evidence', () => {
  it('records the note for the next review without arbitrating', async () => {
    const result = await file({
      evidenceIds: ['e1'],
      kind: 'missed_evidence',
      reason: 'Screenshot e1 shows the export button.',
    });

    expect(result).toMatchObject({ success: true });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(savedDispute()).toMatchObject({
      evidenceIds: ['e1'],
      kind: 'missed_evidence',
      reason: 'Screenshot e1 shows the export button.',
    });
    expect(savedDispute().arbitration).toBeUndefined();
  });

  /**
   * Regression: a note overwrote the round's ruling, which dropped an upheld
   * waiver and let an overruled check be sent to the panel again.
   */
  it('keeps a ruling already made in this round instead of overwriting it', async () => {
    const ruled = {
      dispute: {
        arbitration: { decidedAt: 'then', outcome: 'overruled', votes: [] },
        filedAt: 'then',
        kind: 'invalid_criterion',
        reason: 'Out of scope',
      },
    };
    mocks.upsert.mockResolvedValue({ id: 'res2', metadata: ruled });
    // The guarded write refuses to replace a decided ruling.
    mocks.write.mockResolvedValue(undefined);
    mocks.findResult.mockResolvedValue({ id: 'res2', metadata: ruled });

    expect(await file({ kind: 'missed_evidence', reason: 'It is there' })).toMatchObject({
      error: 'ALREADY_RULED',
      success: false,
    });

    // Filing the same dispute again answers the ruling rather than re-asking the panel.
    expect(await file()).toMatchObject({ success: true });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('rejects evidence that is not on this check', async () => {
    expect(
      await file({ evidenceIds: ['other'], kind: 'missed_evidence', reason: 'See it' }),
    ).toMatchObject({ error: 'UNKNOWN_EVIDENCE', success: false });
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it('rejects an empty argument', async () => {
    expect(await file({ kind: 'missed_evidence', reason: '   ' })).toMatchObject({
      error: 'EMPTY_REASON',
    });
  });
});
