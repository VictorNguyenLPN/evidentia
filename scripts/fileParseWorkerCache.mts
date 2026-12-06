import { createHash } from 'node:crypto';
import { access, readFile, writeFile } from 'node:fs/promises';

interface WorkerCache {
  fingerprint: string;
  inputs: string[];
}

const isMissing = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

const fingerprint = async (inputs: string[]) => {
  const hash = createHash('sha256').update(process.version);
  for (const input of inputs) {
    hash.update(input).update('\0');
    try {
      hash.update('file\0').update(await readFile(input));
    } catch (error) {
      if (!isMissing(error)) throw error;
      // Optional manifests and lockfiles may be absent; their creation still invalidates the cache.
      hash.update('missing\0');
    }
    hash.update('\0');
  }
  return hash.digest('hex');
};

export const isFileParseWorkerCacheValid = async (workerPath: string): Promise<boolean> => {
  try {
    await access(workerPath);
    const cache: unknown = JSON.parse(await readFile(`${workerPath}.cache.json`, 'utf8'));
    if (!cache || typeof cache !== 'object' || !('inputs' in cache) || !('fingerprint' in cache))
      return false;
    if (
      !Array.isArray(cache.inputs) ||
      !cache.inputs.includes(workerPath) ||
      !cache.inputs.every((input): input is string => typeof input === 'string') ||
      typeof cache.fingerprint !== 'string'
    )
      return false;
    return cache.fingerprint === (await fingerprint(cache.inputs));
  } catch (error) {
    if (isMissing(error) || error instanceof SyntaxError) return false;
    throw error;
  }
};

export const writeFileParseWorkerCache = async (workerPath: string, inputs: string[]) => {
  const files = [...new Set([...inputs, workerPath])].sort();
  const cache: WorkerCache = { fingerprint: await fingerprint(files), inputs: files };
  await writeFile(`${workerPath}.cache.json`, JSON.stringify(cache));
};
