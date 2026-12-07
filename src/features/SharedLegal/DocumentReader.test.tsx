import { fireEvent, render, screen, within } from '@testing-library/react';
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
          'sharedLegal.searchToc': 'Search table of contents',
          'sharedLegal.noTocMatches': 'No matching headings.',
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
  it('starts keyboard navigation at TOC search without a back button', async () => {
    render(<DocumentReader document={document} />);
    await userEvent.setup().tab();
    expect(screen.getByPlaceholderText('Search table of contents')).toBe(
      window.document.activeElement,
    );
  });

  it('shows labelled metadata without a back control or source-review annotations', () => {
    render(<DocumentReader document={document} />);
    expect(screen.queryByRole('button', { name: 'Back to all laws' })).toBeNull();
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
    const { container } = render(<DocumentReader document={document} />);
    const scroller = container.querySelector<HTMLElement>(`#${LEGAL_SCROLL_ID}`)!;
    const scrollTo = vi.fn();
    scroller.scrollTo = scrollTo;
    const toc = screen.getByRole('navigation', { name: 'On this page' });
    expect(scroller).not.toContainElement(toc);
    expect(scroller).toContainElement(screen.getByRole('article'));
    const links = Array.from(toc.querySelectorAll('a'));
    expect(links).toHaveLength(4);
    expect(new Set(links.map((link) => link.hash)).size).toBe(4);
    for (const link of links) expect(container.querySelector(link.hash)).not.toBeNull();
    expect(toc.textContent).not.toContain('Khoản');
    fireEvent.click(links[1]);
    expect(scrollTo).toHaveBeenCalledOnce();
    expect(links[1].getAttribute('aria-current')).toBe('location');
  });

  it('filters TOC headings without changing the document and restores the list after clearing', () => {
    render(<DocumentReader document={document} />);
    const search = screen.getByPlaceholderText('Search table of contents');
    const toc = screen.getByRole('navigation', { name: 'On this page' });
    fireEvent.change(search, { target: { value: 'chuong ii' } });
    expect(within(toc).getAllByRole('link')).toHaveLength(2);
    expect(within(toc).queryByText('Chương I')).toBeNull();
    expect(screen.getByText('First clause')).toBeVisible();
    fireEvent.change(search, { target: { value: 'not a heading' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matching headings.');
    expect(within(toc).queryAllByRole('link')).toHaveLength(0);
    fireEvent.change(search, { target: { value: '' } });
    expect(within(toc).getAllByRole('link')).toHaveLength(4);
  });

  it('has no TOC entries for an unstructured preamble-only document', () => {
    expect(legalToc([])).toEqual([]);
    render(
      <DocumentReader
        document={{ ...document, body: { preamble: ['Only text'], sections: [] } }}
      />,
    );
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to all laws' })).toBeNull();
  });
});
