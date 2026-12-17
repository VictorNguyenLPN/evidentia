import type * as LobeUI from '@lobehub/ui';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { FavoriteTarget } from '@/features/Favorites';
import type { LegalDocumentState } from '@/store/legalDocument/initialState';
import { legalCatalogueResource, legalTextSearchResource } from '@/store/legalDocument/projection';
import type * as AuthSelectors from '@/store/user/slices/auth/selectors';
import type {
  SharedLegalCatalogueInput,
  SharedLegalDocument,
  SharedLegalDocumentSummary,
  SharedLegalEmbeddingSummary,
  SharedLegalTextSearchResult,
} from '@/types/legalDocument';

import fileLocale from '../../../packages/locales/src/default/file';
import { SharedLegalPage } from './index';
import { catalogueView } from './testUtils';

const mocks = vi.hoisted(() => ({
  copyToClipboard: vi.fn(),
  input: undefined as SharedLegalCatalogueInput | undefined,
  textResult: undefined as SharedLegalTextSearchResult | undefined,
  documents: undefined as SharedLegalDocumentSummary[] | undefined,
  detailError: undefined as Error | undefined,
  detailValidating: false,
  details: {} as Record<string, SharedLegalDocument>,
  error: undefined as unknown,
  exportTextFile: vi.fn(),
  fetchDetail: vi.fn(),
  embeddingSummary: undefined as SharedLegalEmbeddingSummary | undefined,
  validating: false,
  mobile: false,
  retry: vi.fn(),
  userId: 'reader-a',
}));

vi.mock('@lobehub/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof LobeUI>()),
  copyToClipboard: mocks.copyToClipboard,
}));
vi.mock('@/utils/exportTextFile', () => ({ exportMarkdownFile: mocks.exportTextFile }));

vi.mock('@/store/user/slices/auth/selectors', async (importOriginal) => {
  const original = await importOriginal<typeof AuthSelectors>();
  return {
    ...original,
    userProfileSelectors: { ...original.userProfileSelectors, userId: () => mocks.userId },
  };
});

vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => undefined,
}));
vi.mock('@/hooks/useIsMobileWeb', () => ({ useIsMobileWeb: () => mocks.mobile }));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', async () => ({
  useWorkspaceAwareNavigate: (await import('react-router')).useNavigate,
}));
vi.mock('@/features/NavHeader', () => ({
  NavHeader: ({ left }: { left: React.ReactNode }) => <header>{left}</header>,
}));
vi.mock('@/features/Favorites', () => ({
  FavoriteButton: ({ path }: FavoriteTarget) => <button aria-label="Favorite" data-path={path} />,
}));
vi.mock('@/store/legalDocument/store', () => ({
  useLegalDocumentStore: (
    selector: (
      state: Pick<
        LegalDocumentState,
        'cataloguePages' | 'detail' | 'embeddingSummaries' | 'facets' | 'textSearches'
      >,
    ) => unknown,
  ) => {
    const cataloguePages: LegalDocumentState['cataloguePages'] = {};
    if (mocks.input && mocks.documents) {
      const input = mocks.input;
      const view = catalogueView(mocks.documents, input);
      cataloguePages[legalCatalogueResource.key(input)] = {
        page: view.page,
        rows: view.rows.slice(view.from ? view.from - 1 : 0, view.to),
        total: view.rows.length,
      };
    }
    return selector({
      cataloguePages,
      detail: mocks.details,
      embeddingSummaries: mocks.embeddingSummary ? { all: mocks.embeddingSummary } : {},
      facets: {
        all: (mocks.documents ?? []).map(({ documentType, effectStatus }) => ({
          count: 1,
          documentType,
          effectStatus,
        })),
      },
      textSearches: mocks.textResult
        ? {
            [legalTextSearchResource.key({ page: 2, query: 'Legal text' })]: mocks.textResult,
          }
        : {},
    });
  },
}));
vi.mock('@/store/legalDocument/action', () => ({
  legalDocumentActions: {
    fetchDetail: mocks.fetchDetail,
    useFetchEmbeddingSummary: () => ({
      error: undefined,
      isHydrated: true,
      isValidating: false,
      revalidate: mocks.retry,
    }),
    useCatalogue: (input: SharedLegalCatalogueInput) => {
      mocks.input = input;
      return {
        error: mocks.error,
        isHydrated: true,
        isValidating: mocks.validating,
        revalidate: mocks.retry,
      };
    },
    useFacets: () => ({ isHydrated: true, isValidating: false }),
    useTextSearch: () => ({ isHydrated: true, isValidating: false }),
    useFetchDetail: () => ({
      error: mocks.detailError,
      isHydrated: true,
      isValidating: mocks.detailValidating,
      revalidate: mocks.retry,
    }),
  },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { resolvedLanguage: 'en-US' },
    t: (key: string, values?: Record<string, unknown>) => {
      const text = (fileLocale as Record<string, string>)[key] ?? key;
      return text.replaceAll(/\{\{(\w+)\}\}/g, (_match, name: string) =>
        String(values?.[name] ?? ''),
      );
    },
  }),
}));

const docs = Array.from({ length: 42 }, (_, index): SharedLegalDocumentSummary => ({
  id: `law-${index + 1}`,
  title: `Law ${String(index + 1).padStart(2, '0')}`,
  identity: `${index + 1}/2025`,
  documentType: index % 2 ? 'Nghị định' : 'Luật',
  issueDate: '2025-01-01',
  effectDate: '2025-02-01',
  effectStatus: 'Còn hiệu lực',
}));

const Location = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid={'location'}>
        {location.pathname}
        {location.search}
      </output>
      <button onClick={() => navigate(-1)}>Browser back</button>
    </>
  );
};
const open = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/public-documents${search}`]}>
      <Routes>
        <Route element={<SharedLegalPage />} path={'/public-documents/:lawId?'} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  mocks.input = undefined;
  mocks.textResult = undefined;
  mocks.mobile = false;
  mocks.userId = 'reader-a';
  mocks.documents = docs;
  mocks.embeddingSummary = {
    documentCount: 0,
    eligibleDocumentCount: 299,
    metadataOnlyDocumentCount: 7,
    models: [],
    recommendedModel: { model: 'text-embedding-3-small', provider: 'openai' },
    vectorCount: 0,
  };
  mocks.details = Object.fromEntries(
    docs.map((doc) => [
      doc.id,
      {
        ...doc,
        body: { preamble: ['Legal text'], sections: [] },
        sourceUrl: 'https://vbpl.vn/example',
        updatedAt: new Date('2025-01-02T00:00:00Z'),
        warningCount: 0,
      },
    ]),
  );
  mocks.error = undefined;
  mocks.validating = false;
  mocks.detailError = undefined;
  mocks.detailValidating = false;
  vi.clearAllMocks();
});

describe('legal catalogue controls', () => {
  it('restores a document-text search and links to the matching section', () => {
    mocks.textResult = {
      hasMore: false,
      hits: [
        {
          id: 'law-1',
          identity: '1/2025',
          issueDate: null,
          match: { end: 10, start: 0 },
          path: [2, 1],
          section: 'Section',
          snippet: 'Legal text in a section',
          title: 'Law 01',
        },
      ],
    };
    open('?searchMode=text&text=Legal+text&textPage=2&q=Law+03&view=list');

    expect(screen.getByRole('textbox', { name: 'Enter a phrase from the document' })).toHaveValue(
      'Legal text',
    );
    expect(screen.getByRole('link', { name: 'Law 01' })).toHaveAttribute(
      'href',
      expect.stringContaining('#legal-section-2-1'),
    );
  });

  it('shows zero coverage and an empty model list state for the empty vector store', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    const embedding = within(screen.getByRole('region', { name: 'Dense embedding' }));
    expect(embedding.getByText('0 / 306')).toBeVisible();
    expect(embedding.getByText('0%')).toBeVisible();
    expect(embedding.getByText('No stored embeddings.')).toBeVisible();
    expect(embedding.queryByText('text-embedding-3-small')).toBeNull();
    expect(embedding.queryByRole('list')).toBeNull();
  });

  it('shows overall and per-model coverage against the full corpus and hides the org', () => {
    mocks.embeddingSummary = {
      ...mocks.embeddingSummary!,
      documentCount: 153,
      models: [
        {
          documentCount: 120,
          model: 'example-org/dense-model',
          vectorCount: 500,
        },
        {
          documentCount: 61,
          model: 'local-example',
          vectorCount: 250,
        },
      ],
      vectorCount: 750,
    };
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    const embedding = within(screen.getByRole('region', { name: 'Dense embedding' }));
    const models = within(embedding.getByRole('list', { name: 'Documents by model' }));
    const [dense, local] = models.getAllByRole('listitem');
    expect(embedding.getByText('153 / 306')).toBeVisible();
    expect(embedding.getByText('50%')).toBeVisible();
    expect(within(dense).getByText('dense-model')).toBeVisible();
    expect(within(dense).getByText('120')).toBeVisible();
    expect(within(dense).getByText('39.2%')).toBeVisible();
    expect(within(local).getByText('local-example')).toBeVisible();
    expect(within(local).getByText('61')).toBeVisible();
    expect(within(local).getByText('19.9%')).toBeVisible();
    expect(embedding.queryByText(/example-org/)).toBeNull();
  });

  it('lets readers open the full catalogue overview below search even when results are filtered', () => {
    mocks.documents = [...docs.slice(0, 3), { ...docs[3], effectStatus: null }];
    open('?q=no-such-law');
    expect(screen.queryByRole('region', { name: 'Document status' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    const summary = screen.getByRole('region', { name: 'Document status' });
    const search = screen.getByRole('textbox', { name: 'Search by title or document number' });
    expect(search.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(summary).toHaveTextContent('4Total documents');
    expect(summary).toHaveTextContent('Còn hiệu lực3 · 75%');
    expect(summary).toHaveTextContent('Not specified1 · 25%');
    expect(screen.getByText('No documents match these filters.')).toBeTruthy();
  });

  it('keeps mobile search and results visible while filters are collapsed', async () => {
    mocks.mobile = true;
    open('?view=grid');
    const filters = screen.getByRole('button', { name: 'Filters' });
    const list = screen.getByRole('list', { name: 'Public documents' });
    const results = within(list).getAllByRole('listitem');
    expect(results).toHaveLength(20);
    const [firstResult] = results;
    expect(within(firstResult).getByRole('link', { name: 'Law 01' })).toBeVisible();
    expect(firstResult).toHaveTextContent('2025-01-01 · Còn hiệu lực');
    expect(screen.queryByRole('region', { name: 'Document status' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Grid' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Status' })).toBeNull();
    await userEvent.click(filters);
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeVisible();
    await userEvent.click(filters);
    expect(screen.queryByRole('combobox', { name: 'Status' })).toBeNull();
  });

  it('opens the column menu with the keyboard, marks the selection and hides it in List', async () => {
    open();
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'Columns per row' });
    const grid = screen.getByRole('button', { name: 'Grid' });
    const list = screen.getByRole('button', { name: 'List' });
    expect(trigger.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(grid.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    trigger.focus();
    await user.keyboard('{Enter}');
    expect(
      (await screen.findByRole('menuitemcheckbox', { name: 'Columns: 4' })).getAttribute(
        'aria-checked',
      ),
    ).toBe('true');
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(trigger);
    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.queryByRole('button', { name: 'Columns per row' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Grid' }));
    expect(screen.getByRole('button', { name: 'Columns per row' })).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('defaults to a four-column grid and restores saved display preferences for the same user', async () => {
    const user = userEvent.setup();
    const first = open('?page=2');
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Columns per row' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Columns: 2' }));
    expect(screen.getByText('Showing 21–40 of 42 documents')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'List' }));
    first.unmount();
    const second = open();
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Grid' }));
    expect(screen.getByRole('button', { name: 'Columns per row' }).textContent).toContain(
      'Columns: 2',
    );
    second.unmount();
    mocks.userId = 'reader-b';
    open();
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Columns per row' }).textContent).toContain(
      'Columns: 4',
    );
  });

  it('ignores invalid saved display settings and supports URL mode overrides', () => {
    localStorage.setItem(
      'shared-legal-display:reader-a',
      JSON.stringify({ view: 'broken', columns: '100' }),
    );
    const first = open();
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true');
    first.unmount();
    localStorage.setItem(
      'shared-legal-display:reader-a',
      JSON.stringify({ view: 'list', columns: '3' }),
    );
    open('?view=grid');
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('uses the same page size from the first list page onward', async () => {
    mocks.documents = docs.slice(0, 24);
    open('?view=list');
    const user = userEvent.setup();
    const table = within(screen.getByRole('table', { name: 'Public documents' }));
    const titles = () => table.getAllByRole('link').map((link) => link.textContent);
    expect(titles()).toEqual(docs.slice(0, 20).map((doc) => doc.title));
    expect(screen.getByText('Showing 1–20 of 24 documents')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(titles()).toEqual(docs.slice(20, 24).map((doc) => doc.title));
    expect(screen.getByText('Showing 21–24 of 24 documents')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('offers the same document favorite outside the card link, in list view, and in the reader', async () => {
    mocks.documents = docs.slice(0, 1);
    open('?q=Law');
    const user = userEvent.setup();
    const link = screen.getByRole('link', { name: 'Law 01' });
    const favoritePath = '/public-documents/law-1';
    expect(link).not.toContainElement(screen.getByRole('button', { name: 'Favorite' }));
    expect(screen.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
      'data-path',
      favoritePath,
    );
    await user.click(screen.getByRole('button', { name: 'List' }));
    const table = within(screen.getByRole('table', { name: 'Public documents' }));
    expect(table.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
      'data-path',
      favoritePath,
    );
    await user.click(table.getByRole('link', { name: 'Law 01' }));
    expect(screen.getByRole('button', { name: 'Favorite' })).toHaveAttribute(
      'data-path',
      favoritePath,
    );
  });

  it('downloads the selected document text and copies its canonical link or number from the list', async () => {
    mocks.documents = docs.slice(0, 1);
    mocks.fetchDetail.mockResolvedValueOnce({ applied: true, data: mocks.details['law-1'] });
    open('?view=list&q=Law');
    const user = userEvent.setup();
    const row = within(screen.getByRole('row', { name: /Law 01/ }));
    expect(row.getByRole('button', { name: 'Favorite' })).toBeVisible();
    await user.click(row.getByRole('button', { name: 'Download Markdown' }));
    await waitFor(() => {
      expect(mocks.fetchDetail).toHaveBeenCalledExactlyOnceWith('law-1');
      expect(mocks.exportTextFile).toHaveBeenCalledExactlyOnceWith(
        '# Law 01\n\nLegal text\n\nhttps://vbpl.vn/example',
        '1_2025',
      );
    });

    const actions = row.getByRole('button', { name: 'Actions for 1/2025' });
    await user.click(actions);
    await user.click(screen.getByRole('menuitem', { name: 'popover.copyLink' }));
    expect(mocks.copyToClipboard).toHaveBeenLastCalledWith(
      `${window.location.origin}/public-documents/law-1`,
    );
    await user.click(actions);
    await user.click(screen.getByRole('menuitem', { name: 'Copy document number' }));
    expect(mocks.copyToClipboard).toHaveBeenLastCalledWith('1/2025');
  });

  it('switches list/grid without losing pagination and keeps grid when returning from a document', async () => {
    open('?page=2&status=Còn+hiệu+lực');
    const user = userEvent.setup();
    expect(screen.queryByRole('columnheader', { name: 'Document type' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Grid' }));
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Showing 21–40 of 42 documents')).toBeTruthy();
    expect(await screen.findAllByRole('link')).toHaveLength(20);
    await user.click(screen.getByRole('link', { name: 'Law 21' }));
    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('location').textContent).toContain('page=2');
    expect(screen.getByTestId('location').textContent).toContain('status=');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getAllByRole('link')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText('Showing 41–42 of 42 documents')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toContain('page=3');
  });

  it('shows no-match feedback in grid and retains the view when clearing filters', async () => {
    open('?view=grid&q=no-such-law');
    expect(screen.getByText('No documents match these filters.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findAllByRole('link')).toHaveLength(20);
    expect(screen.getByTestId('location').textContent).toBe('/public-documents?view=grid');
  });

  it('shows labelled legal metadata and the original document link in each list row', () => {
    open('?view=list');
    const table = screen.getByRole('table', { name: 'Public documents' });
    expect(within(table).getByRole('columnheader', { name: 'Actions' })).toBeVisible();
    const firstRow = table.querySelector('tbody tr')!;
    expect(firstRow.textContent).toContain('Law 01');
    expect(firstRow.textContent).toContain('1/2025');
    expect(firstRow.textContent).toContain('2025-01-01');
    expect(firstRow.textContent).toContain('Còn hiệu lực');
    expect(screen.getByRole('link', { name: 'Law 01' })).toHaveAttribute(
      'href',
      '/public-documents/law-1?view=list',
    );
  });

  it('keeps the table shape while loading, then distinguishes an empty corpus', () => {
    mocks.documents = undefined;
    mocks.validating = true;
    const { unmount } = open('?view=list');
    expect(screen.getByRole('table').closest('[aria-busy]')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    expect(screen.queryByText('No shared legal documents yet.')).toBeNull();
    unmount();
    mocks.documents = [];
    mocks.validating = false;
    open();
    expect(screen.getByText('No shared legal documents yet.')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
  });

  it('preserves useful rows and offers retry after a background refresh fails', () => {
    mocks.error = new Error('Temporary read failure');
    open();
    expect(screen.getByRole('link', { name: 'Law 01' })).toBeTruthy();
    expect(screen.getByText('Showing 1–20 of 42 documents')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /retry|reload/i }));
    expect(mocks.retry).toHaveBeenCalledOnce();
  });

  it.each(['grid', 'list'])('opens a document from %s with the keyboard', async (view) => {
    open(`?view=${view}`);
    const user = userEvent.setup();
    screen.getByRole('link', { name: 'Law 01' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'Law 01' })).toBeTruthy();
  });

  it('shows 20 rows and preserves page/filter state through reading and back navigation', () => {
    open('?page=2&status=Còn+hiệu+lực');
    expect(screen.getByText('Showing 21–40 of 42 documents')).toBeTruthy();
    expect(screen.getByRole('banner')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Law 01' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Law 21' }));
    expect(screen.getByRole('heading', { name: 'Law 21' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(screen.getByRole('banner')).toBeVisible();
    expect(screen.getByText('Showing 21–40 of 42 documents')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toContain('page=2');
    expect(screen.getByTestId('location').textContent).toContain('status=');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Showing 41–42 of 42 documents')).toBeTruthy();
  });

  it.each(['loading', 'error'])(
    'keeps the header frame without detail controls while %s',
    async (state) => {
      mocks.details = {};
      mocks.detailValidating = state === 'loading';
      if (state === 'error') mocks.detailError = new Error('Temporary read failure');

      open('?view=list');
      const user = userEvent.setup();
      await user.click(screen.getByRole('link', { name: 'Law 01' }));
      const header = within(screen.getByRole('banner'));
      expect(header.queryByRole('link')).not.toBeInTheDocument();
      expect(header.queryByRole('button')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Browser back' }));
      expect(screen.getByRole('heading', { name: 'Public documents' })).toBeVisible();
    },
  );

  it('searches, resets page on change, reports no matches, and clears the URL filters', async () => {
    open('?page=2');
    const input = screen.getByRole('textbox', { name: 'Search by title or document number' });
    fireEvent.change(input, { target: { value: '1/2025' } });
    expect(screen.getByTestId('location').textContent).not.toContain('page=2');
    expect(screen.getByRole('link', { name: 'Law 01' })).toBeTruthy();
    fireEvent.change(input, { target: { value: 'Legal text' } });
    expect(await screen.findByText('No documents match these filters.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Showing 1–20 of 42 documents')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/public-documents');
  });

  it('filters the table using the actual document-type selector', async () => {
    open();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.click(screen.getByRole('combobox', { name: 'Document type' }));
    await user.click(await screen.findByRole('option', { name: 'Nghị định' }));
    expect(screen.getByText('Showing 1–20 of 21 documents')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Law 01' })).toBeNull();
    expect(screen.getByTestId('location').textContent).toContain('type=');
  });

  it('shows a retryable initial error rather than claiming the corpus is empty', () => {
    mocks.documents = undefined;
    mocks.error = new Error('Temporary read failure');
    open();
    expect(screen.queryByText('No shared legal documents yet.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /retry|reload/i }));
    expect(mocks.retry).toHaveBeenCalledOnce();
  });
});
