import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SharedLegalDocument } from '@/types/legalDocument';
import { buildLegalDocumentBody } from '@/utils/legalDocument';

import { DocumentReader, LEGAL_SCROLL_ID } from './DocumentReader';
import { legalToc } from './toc';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      (
        ({
          'sharedLegal.back': 'Back to all laws',
          'sharedLegal.toc': 'On this page',
          'sharedLegal.identity': 'Document number',
          'sharedLegal.status': 'Status',
          'sharedLegal.issueDate': 'Issued on',
          'sharedLegal.effectDate': 'Effective date',
          'sharedLegal.sourceLabel': 'Source',
          'sharedLegal.source': 'View source',
          'sharedLegal.sourceNotice': 'Reconstructed from the supplied source.',
          'sharedLegal.reviewNotice': 'Some source information needs review.',
        }) as Record<string, string>
      )[key] ?? key,
  }),
}));

const document: SharedLegalDocument = {
  documentType: 'Luật',
  id: 'law-one',
  title: 'Law One',
  identity: '1/2025',
  issueDate: '2025-01-01',
  effectDate: '2025-02-01',
  effectStatus: 'Còn hiệu lực',
  sourceUrl: 'https://vbpl.vn/example',
  warningCount: 2,
  body: buildLegalDocumentBody([
    { hierarchy_path: ['Law One', 'Chương I', 'Điều 1', 'Khoản 1'], text: 'First clause' },
    {
      hierarchy_path: ['Law One', 'Chương II', 'Điều 1', 'Khoản 1'],
      text: 'Another article with the same number',
    },
  ]),
};

describe('legal document reader', () => {
  it('places the back control first in keyboard navigation', async () => {
    render(<DocumentReader document={document} onBack={vi.fn()} />);
    await userEvent.setup().tab();
    expect(screen.getByRole('button', { name: 'Back to all laws' })).toBe(
      window.document.activeElement,
    );
  });

  it('shows labelled metadata, a back control, and no source-review annotations', () => {
    const onBack = vi.fn();
    render(<DocumentReader document={document} onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back to all laws' }));
    expect(onBack).toHaveBeenCalledOnce();
    for (const text of [
      'Document number',
      '1/2025',
      'Issued on',
      '2025-01-01',
      'Effective date',
      '2025-02-01',
      'Status',
      'Còn hiệu lực',
    ])
      expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View source' }).getAttribute('href')).toBe(
      document.sourceUrl,
    );
    expect(screen.queryByText(/Reconstructed from/)).toBeNull();
    expect(screen.queryByText(/Some source information/)).toBeNull();
  });

  it('links the TOC to unique sections in the reading scroll container', () => {
    const { container } = render(
      <div id={LEGAL_SCROLL_ID}>
        <DocumentReader document={document} onBack={vi.fn()} />
      </div>,
    );
    const scroller = container.querySelector<HTMLElement>(`#${LEGAL_SCROLL_ID}`)!;
    const scrollTo = vi.fn();
    scroller.scrollTo = scrollTo;
    const toc = screen.getByRole('navigation', { name: 'On this page' });
    const links = Array.from(toc.querySelectorAll('a'));
    expect(links).toHaveLength(4);
    expect(new Set(links.map((link) => link.hash)).size).toBe(4);
    for (const link of links) expect(container.querySelector(link.hash)).not.toBeNull();
    expect(toc.textContent).not.toContain('Khoản');
    fireEvent.click(links[1]);
    expect(scrollTo).toHaveBeenCalledOnce();
    expect(links[1].getAttribute('aria-current')).toBe('location');
  });

  it('has no TOC entries for an unstructured preamble-only document', () => {
    expect(legalToc([])).toEqual([]);
    render(
      <DocumentReader
        document={{ ...document, body: { preamble: ['Only text'], sections: [] } }}
        onBack={vi.fn()}
      />,
    );
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
  });
});
