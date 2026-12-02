import { describe, expect, it, vi } from 'vitest';

import type { FileServiceDeps } from './types';
import { ensureFullUrl, generateFileMetadata, validateFile } from './validation';

const createBusinessError = (message: string) => {
  const err = new Error(message);
  err.name = 'BusinessError';
  return err;
};

describe('file validation helpers', () => {
  describe('validateFile', () => {
    it('rejects files larger than 100MB', async () => {
      const file = { name: 'big.txt', size: 100 * 1024 * 1024 + 1, type: 'text/plain' } as File;

      await expect(validateFile(createBusinessError, file)).rejects.toThrow(
        'File size exceeds maximum limit of 100MB',
      );
    });

    it('rejects filenames longer than 255 characters', async () => {
      const file = {
        name: `${'a'.repeat(252)}.txt`,
        size: 10,
        type: 'text/plain',
      } as File;

      await expect(validateFile(createBusinessError, file)).rejects.toThrow(
        'Filename is too long (max 255 characters)',
      );
    });

    it('accepts allowed MIME prefixes', async () => {
      const file = { name: 'doc.bin', size: 10, type: 'application/pdf' } as File;

      await expect(validateFile(createBusinessError, file)).resolves.toBeUndefined();
    });

    it('accepts application/octet-stream when extension is in allowlist', async () => {
      const file = { name: 'notes.md', size: 10, type: 'application/octet-stream' } as File;

      await expect(validateFile(createBusinessError, file)).resolves.toBeUndefined();
    });

    it('rejects unsupported MIME type and extension unless skipped', async () => {
      const file = { name: 'payload.exe', size: 10, type: 'application/x-msdownload' } as File;

      await expect(validateFile(createBusinessError, file, false)).rejects.toThrow(
        "File type 'application/x-msdownload' is not supported",
      );
      await expect(validateFile(createBusinessError, file, true)).resolves.toBeUndefined();
    });
  });

  describe('generateFileMetadata', () => {
    it('uses default uploads directory and preserves filename in path', () => {
      const file = { name: 'report.pdf' } as File;
      const meta = generateFileMetadata(file);

      expect(meta.dirname).toBe('uploads');
      expect(meta.filename).toMatch(/_report\.pdf$/);
      expect(meta.path).toMatch(/^uploads\/\d{4}-\d{2}-\d{2}\/.+_report\.pdf$/);
    });

    it('uses custom directory when provided', () => {
      const file = { name: 'image.png' } as File;
      const meta = generateFileMetadata(file, 'custom/dir');

      expect(meta.dirname).toBe('custom/dir');
      expect(meta.path.startsWith('custom/dir/')).toBe(true);
    });
  });

  describe('ensureFullUrl', () => {
    it('returns empty string for missing url and keeps http(s) urls unchanged', async () => {
      const getFullFileUrl = vi.fn().mockResolvedValue('https://cdn.example.com/files/a.png');
      const deps = { coreFileService: { getFullFileUrl } } as unknown as FileServiceDeps;

      expect(await ensureFullUrl(deps, undefined)).toBe('');
      expect(await ensureFullUrl(deps, 'https://example.com/a.png')).toBe(
        'https://example.com/a.png',
      );
      expect(await ensureFullUrl(deps, 'files/a.png')).toBe('https://cdn.example.com/files/a.png');
      expect(getFullFileUrl).toHaveBeenCalledWith('files/a.png');
    });
  });
});
