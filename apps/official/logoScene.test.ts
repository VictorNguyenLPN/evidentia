import { describe, expect, it } from 'vitest';

import { surfaceDistance } from './logoScene';

const frontSurfaceZ = (x: number, y: number) => {
  let inside = 0;
  let outside = 0.5;
  for (let i = 0; i < 20; i++) {
    const z = (inside + outside) / 2;
    if (surfaceDistance(x, y, z * z) < 0) inside = z;
    else outside = z;
  }
  return (inside + outside) / 2;
};

describe('logo surface', () => {
  it('keeps the violet shoulder free of a sharp bend across the connector end', () => {
    const step = 1 / 64;
    const x = 5 * step;
    const y = ((2 * (184 - 42)) / 3 + 3) * step;
    const below = frontSurfaceZ(x, y - step);
    const center = frontSurfaceZ(x, y);
    const above = frontSurfaceZ(x, y + step);

    const slopeChange = Math.abs(above - 2 * center + below) / step;
    expect(slopeChange).toBeLessThan(0.1);
  });
});
