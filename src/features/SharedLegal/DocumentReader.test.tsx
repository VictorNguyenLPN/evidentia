import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { FavoriteTarget } from '@/features/Favorites/useFavoriteToggle';
import type { SharedLegalDocument } from '@/types/legalDocument';
import { buildLegalDocumentBody } from '@/utils/legalDocument';

import { DocumentReader, LEGAL_SCROLL_ID } from './DocumentReader';
import { legalToc } from './toc';

const favoriteTarget = vi.hoisted(() => vi.fn());
vi.mock('@/features/Favorites', () => ({
  FavoriteButton: (target: FavoriteTarget) => {
    favoriteTarget(target);
    return <button aria-label="Favorite" />;
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      (
        ({
          'sharedLegal.toc': 'On this page',
          'sharedLegal.searchToc': 'Search table of contents',
          'sharedLegal.noTocMatches': 'No matching headings.',
          'sharedLegal.identity': 'Document number',
          'sharedLegal.unknown': 'Not specified',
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
  updatedAt: new Date('2025-02-03T12:30:00Z'),
  warningCount: 2,
  body: buildLegalDocumentBody([
    { hierarchy_path: ['Law One', 'Chương I', 'Điều 1', 'Khoản 1'], text: 'First clause' },
    {
      hierarchy_path: ['Law One', 'Chương II', 'Điều 1', 'Khoản 1'],
      text: 'Another article with the same number',
    },
  ]),
};

const renderReader = (reader: ReactElement, entry = '/public-documents/law-one?q=test&page=2') =>
  render(<MemoryRouter initialEntries={[entry]}>{reader}</MemoryRouter>);

describe('legal document reader', () => {
  it('shows the favorite and update time in the header and keeps the TOC reachable', async () => {
    renderReader(<DocumentReader document={document} />);
    const header = screen.getByRole('banner');
    const favorite = within(header).getByRole('button', { name: 'Favorite' });
    expect(within(header).getByText('1/2025')).toBeVisible();
    expect(within(header).queryByText('Law One')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Law One' })).toBeVisible();
    expect(header.querySelector('time')).toHaveAttribute(
      'datetime',
      document.updatedAt.toISOString(),
    );
    const back = within(header).getByRole('link', { name: 'sharedLegal.backToCatalogue' });
    expect(back).toHaveAttribute('href', '/public-documents?q=test&page=2');
    expect(favoriteTarget).toHaveBeenLastCalledWith({
      path: '/public-documents/law-one',
      targetId: 'law-one',
      title: '1/2025',
      type: 'legalDocument',
    });
    favorite.focus();
    const user = userEvent.setup();
    await user.tab();
    const actions = within(header).getByRole('button', { name: 'libraries.actionsFor' });
    expect(actions).toHaveFocus();
    await user.keyboard('{Enter}');
    const menu = within(screen.getByRole('menu'));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'sharedLegal.downloadMarkdown',
      'popover.copyLink',
      'sharedLegal.copyDocumentNumber',
    ]);
    await user.keyboard('{Escape}');
    await user.tab();
    expect(back).toHaveFocus();
    await user.tab();
    expect(screen.getByPlaceholderText('Search table of contents')).toBe(
      window.document.activeElement,
    );
  });

  it('scrolls a deep link to its nested section when the reader mounts', () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = function (options) {
      scrolled(this.id, options);
    };
    try {
      renderReader(
        <DocumentReader document={document} />,
        '/public-documents/law-one#legal-section-1-0-0',
      );
      expect(scrolled).toHaveBeenCalledWith('legal-section-1-0-0', { block: 'start' });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('uses the localized fallback in the header when the document number is blank', () => {
    renderReader(<DocumentReader document={{ ...document, identity: ' ' }} />);
    expect(within(screen.getByRole('banner')).getByText('Not specified')).toBeVisible();
  });

  it('shows labelled metadata without source-review annotations', () => {
    renderReader(<DocumentReader document={document} />);
    const article = within(screen.getByRole('article'));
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
      expect(article.getByText(text)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View source' }).getAttribute('href')).toBe(
      document.sourceUrl,
    );
    expect(screen.queryByText(/Reconstructed from/)).toBeNull();
    expect(screen.queryByText(/Some source information/)).toBeNull();
  });

  it('links the TOC to unique sections in the reading scroll container', () => {
    const { container } = renderReader(<DocumentReader document={document} />);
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
    renderReader(<DocumentReader document={document} />);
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
    renderReader(
      <DocumentReader
        document={{ ...document, body: { preamble: ['Only text'], sections: [] } }}
      />,
    );
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
  });
});
