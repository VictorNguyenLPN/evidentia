import { expect, it, vi } from 'vitest';

import { checkReadiness } from './readiness.cjs';

it('waits until both HTTP and the database are ready', async () => {
  let completeHttp!: () => void;
  const fetchPage = () =>
    new Promise<void>((resolve) => {
      completeHttp = resolve;
    });
  const checkDatabase = vi.fn().mockResolvedValue(undefined);
  const finish = vi.fn();
  const ready = checkReadiness({ checkDatabase, fetchPage }).then(finish);
  expect(checkDatabase).toHaveBeenCalledOnce();
  expect(finish).not.toHaveBeenCalled();
  completeHttp();
  await ready;
  expect(finish).toHaveBeenCalledOnce();
});

it('rejects readiness when either dependency fails', async () => {
  const healthy = async () => {};
  const failing = async () => {
    throw new Error('unavailable');
  };
  await expect(checkReadiness({ checkDatabase: failing, fetchPage: healthy })).rejects.toThrow();
  await expect(checkReadiness({ checkDatabase: healthy, fetchPage: failing })).rejects.toThrow();
});
