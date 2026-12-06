import { describe, expect, it } from 'vitest';

import manifest from './manifest';

describe('Evidentia installation manifest', () => {
  it('uses local Evidentia icons with the correct MIME type', () => {
    const result = manifest();
    expect(result.name).toBe('Evidentia');
    expect(result.id).toBe('evidentia');
    expect(result.icons).toContainEqual({
      purpose: 'any',
      sizes: 'any',
      src: '/logo.svg',
      type: 'image/svg+xml',
    });
    expect(result.icons?.every((icon) => icon.src.startsWith('/'))).toBe(true);
  });
});
