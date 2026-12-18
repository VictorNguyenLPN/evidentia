import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

import { z } from 'zod';

const rankSchema = z.array(z.object({ id: z.string(), score: z.number().positive() }));
const responseSchema = z.object({
  error: z.boolean().optional(),
  hits: rankSchema.optional(),
  id: z.number().int(),
});

const MAX_PENDING_SEARCHES = 8;
const WORKER_TIMEOUT_MS = 5000;
const IDLE_TIMEOUT_MS = 60_000;

export const keywordProcessEnv = () => ({
  NEXT_PUBLIC_DEVELOPER_DEBUG: process.env.NEXT_PUBLIC_DEVELOPER_DEBUG,
  NEXT_PUBLIC_I18N_DEBUG: process.env.NEXT_PUBLIC_I18N_DEBUG,
  NEXT_PUBLIC_I18N_DEBUG_BROWSER: process.env.NEXT_PUBLIC_I18N_DEBUG_BROWSER,
  NEXT_PUBLIC_I18N_DEBUG_SERVER: process.env.NEXT_PUBLIC_I18N_DEBUG_SERVER,
  NODE_ENV: process.env.NODE_ENV,
  OPENBLAS_NUM_THREADS: '1',
  PATH: process.env.PATH,
});

export const startKeywordProcess = async (
  executable: string,
  workerPath: string,
  directory: string,
) => {
  const child = spawn(executable, [workerPath, 'serve', directory], {
    env: keywordProcessEnv(),
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const lines = createInterface({ input: child.stdout });
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  let stopped = false;
  let nextId = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const pending = new Map<
    number,
    (error: Error | undefined, hits?: z.infer<typeof rankSchema>) => void
  >();

  const stop = (reason = new Error('Keyword worker stopped')) => {
    if (stopped) return;
    stopped = true;
    clearTimeout(idle);
    for (const finish of pending.values()) finish(reason);
    lines.close();
    child.kill();
  };
  const resetIdle = () => {
    clearTimeout(idle);
    if (!pending.size && !stopped) idle = setTimeout(stop, IDLE_TIMEOUT_MS);
  };
  child.on('error', () => stop());
  child.stdin.on('error', () => stop());
  child.on('exit', () => stop());
  lines.on('error', () => stop());

  const startup = AbortSignal.timeout(WORKER_TIMEOUT_MS);
  try {
    const line = await Promise.race([
      once(lines, 'line', { signal: startup }).then(([value]) => value as string),
      closed.then(() => ''),
    ]);
    const ready = z.object({ ready: z.literal(true) }).safeParse(JSON.parse(line)).success;
    if (!ready || stopped) throw new Error('Keyword worker failed to start');
  } catch {
    stop();
    await closed;
    throw new Error('Keyword worker failed to start');
  }

  lines.on('line', (line) => {
    try {
      const { error, hits, id } = responseSchema.parse(JSON.parse(line));
      pending.get(id)?.(error || !hits ? new Error('Keyword search failed') : undefined, hits);
    } catch {
      stop(new Error('Invalid keyword worker response'));
    }
  });
  resetIdle();

  const search = (query: string, limit: number, signal: AbortSignal) =>
    new Promise<z.infer<typeof rankSchema>>((resolve, reject) => {
      signal.throwIfAborted();
      if (stopped || pending.size >= MAX_PENDING_SEARCHES) {
        reject(new Error('Keyword worker busy or unavailable'));
        return;
      }
      clearTimeout(idle);
      const id = ++nextId;
      const onAbort = () => reject(signal.reason);
      const timeout = setTimeout(
        () => stop(new Error('Keyword worker timed out')),
        WORKER_TIMEOUT_MS,
      );
      signal.addEventListener('abort', onAbort, { once: true });
      pending.set(id, (error, hits) => {
        clearTimeout(timeout);
        pending.delete(id);
        signal.removeEventListener('abort', onAbort);
        resetIdle();
        if (error) reject(error);
        else resolve(hits ?? []);
      });
      child.stdin.write(`${JSON.stringify({ id, limit, query })}\n`);
    });

  return { closed, isRunning: () => !stopped, search, stop };
};
