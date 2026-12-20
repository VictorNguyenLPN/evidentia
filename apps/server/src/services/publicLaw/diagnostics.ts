import { toRecord } from '@lobechat/utils/object';

const errorCode = (value: unknown) =>
  typeof value === 'number' || (typeof value === 'string' && /^[A-Z0-9_]{1,40}$/.test(value))
    ? value
    : undefined;

export const logPublicLawFailure = (stage: string, error: unknown) => {
  const details = toRecord(error);
  const cause = toRecord(details?.cause);
  console.warn('[public-law] Search failed', {
    causeCode: errorCode(cause?.code ?? cause?.status),
    code: errorCode(details?.code ?? details?.status),
    stage,
    timedOut: details?.name === 'TimeoutError' || cause?.killed === true || undefined,
  });
};
