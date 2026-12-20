import { AssertionError } from 'node:assert';

export class ImportFailure extends Error {
  constructor(
    readonly code: string,
    readonly documentId?: string,
  ) {
    super(code);
  }
}

export const importDiagnostic = (error: unknown, databaseCommitted = false) => ({
  code: error instanceof ImportFailure ? error.code : 'IMPORT_FAILED',
  databaseCommitted,
  ...(error instanceof ImportFailure && error.documentId && { documentId: error.documentId }),
});

export const verifyImportDocument = (documentId: string, verify: () => void) => {
  try {
    verify();
  } catch (error) {
    if (error instanceof AssertionError)
      throw new ImportFailure('EXISTING_DOCUMENT_CHANGED', documentId);
    throw error;
  }
};
