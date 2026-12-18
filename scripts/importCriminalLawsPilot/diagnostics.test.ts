import assert from 'node:assert/strict';

import { expect, it } from 'vitest';

import { importDiagnostic, ImportFailure, verifyImportDocument } from './diagnostics';

it('reports the affected document without assertion payloads', () => {
  try {
    verifyImportDocument('law-001', () => assert.deepEqual({ body: 'private-source' }, {}));
    throw new Error('Expected verification to fail');
  } catch (error) {
    expect(importDiagnostic(error)).toEqual({
      code: 'EXISTING_DOCUMENT_CHANGED',
      databaseCommitted: false,
      documentId: 'law-001',
    });
  }
});

it('distinguishes an artifact failure from an incomplete database import', () => {
  expect(importDiagnostic(new ImportFailure('RESULT_WRITE_FAILED'), true)).toEqual({
    code: 'RESULT_WRITE_FAILED',
    databaseCommitted: true,
  });
  expect(importDiagnostic(new Error('raw upstream error'))).toEqual({
    code: 'IMPORT_FAILED',
    databaseCommitted: false,
  });
});
