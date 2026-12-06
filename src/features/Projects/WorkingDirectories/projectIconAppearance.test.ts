import { describe, expect, it } from 'vitest';

import { projectIconAvatar, readProjectIconAppearance } from './projectIconAppearance';

describe('project icon appearance', () => {
  it('keeps the selected icon and color in a reusable SVG avatar', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('data-project-icon', 'scale');
    svg.setAttribute('stroke', '#f43f5e');
    const avatar = projectIconAvatar(svg);
    expect(readProjectIconAppearance(avatar)).toEqual({ id: 'scale', color: '#f43f5e' });
  });

  it.each([
    undefined,
    null,
    '📚',
    'https://cdn/logo.png',
    'data:image/svg+xml,%',
    'data:image/svg+xml,<broken',
  ])('leaves ordinary or malformed avatars alone: %s', (avatar) => {
    expect(readProjectIconAppearance(avatar)).toBeUndefined();
  });

  it.each([
    '<svg data-project-icon="unknown" stroke="#ffffff"/>',
    '<svg data-project-icon="folder" stroke="url(https://example.com)"/>',
    '<svg data-project-icon="folder" stroke="#fff"/>',
    '<div data-project-icon="folder" stroke="#ffffff"/>',
  ])('ignores unsupported icon data', (svg) => {
    expect(
      readProjectIconAppearance(`data:image/svg+xml,${encodeURIComponent(svg)}`),
    ).toBeUndefined();
  });
});
