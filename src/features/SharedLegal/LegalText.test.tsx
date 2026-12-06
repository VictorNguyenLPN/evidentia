import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { buildLegalDocumentBody } from '@/utils/legalDocument';

import { LegalText } from './LegalText';

describe('legal reading view', () => {
  it('renders each ancestor once, numbers clauses, and retains source paragraph order', () => {
    const body = buildLegalDocumentBody([
      { hierarchy_path: ['Law', 'Chương I', 'Điều 1', 'Khoản 1'], text: 'First clause' },
      { hierarchy_path: ['Law', 'Chương I', 'Điều 1', 'Khoản 2'], text: '2. Second clause' },
    ]);
    const { container } = render(<LegalText body={body} />);
    expect(screen.getAllByRole('heading', { name: 'Chương I' })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { name: 'Điều 1' })).toHaveLength(1);
    const paragraphs = Array.from(container.querySelectorAll('p')).map((node) => node.textContent);
    expect(paragraphs).toEqual(['1. First clause', '2. Second clause']);
    expect(container.textContent).not.toContain(' > ');
  });

  it('keeps clause lead-ins before their lettered points', () => {
    const body = buildLegalDocumentBody([
      {
        hierarchy_path: ['Law', 'Điều 1', 'Khoản 1. Applies to:', 'Điểm a'],
        text: 'a) First case',
      },
    ]);
    const { container } = render(<LegalText body={body} />);
    expect(Array.from(container.querySelectorAll('p')).map((node) => node.textContent)).toEqual([
      '1. Applies to: ',
      'a) First case',
    ]);
  });
});
