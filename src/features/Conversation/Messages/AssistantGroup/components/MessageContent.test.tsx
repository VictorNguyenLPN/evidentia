/**
 * @vitest-environment happy-dom
 */
import type { GroundingSearch, UIChatMessage } from '@lobechat/types';
import type { MarkdownProps } from '@lobehub/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import { visit } from 'unist-util-visit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MessageContent } from './MessageContent';

let mockRehypePlugins: MarkdownProps['rehypePlugins'];
let mockStoreContent = 'original full content';
let mockStoreHasTools = true;
let mockIsGenerating = false;
let mockDisplayMessages: UIChatMessage[] = [];
let mockStoreMessage:
  | {
      createdAt?: number;
      metadata?: { isMultimodal?: boolean; tempDisplayContent?: string };
      search?: GroundingSearch;
    }
  | undefined = { createdAt: 1000 };

vi.mock('@/features/Conversation/Markdown', () => ({
  MarkdownMessage: ({ children, className, ref, rehypePlugins }: MarkdownProps) => {
    mockRehypePlugins = rehypePlugins;
    return (
      <div className={className} data-testid="markdown" ref={ref}>
        {children}
      </div>
    );
  },
}));

vi.mock('@/features/Conversation/Messages/components/ContentLoading', () => ({
  ContentLoading: ({ id }: { id: string }) => <div data-testid="loading">{id}</div>,
}));

vi.mock('@/features/Conversation/Messages/components/RichContentRenderer', () => ({
  RichContentRenderer: ({ parts }: { parts: { image?: string; type: string }[] }) => (
    <div data-testid="rich-content">
      {parts.map((part) =>
        part.type === 'image' ? <img key={part.image} src={part.image} /> : null,
      )}
    </div>
  ),
}));

vi.mock('../../../store', () => ({
  dataSelectors: {
    getBlockContent: () => () => mockStoreContent,
    getBlockHasTools: () => () => mockStoreHasTools,
    getBlockMetadata: () => () => mockStoreMessage?.metadata,
    getDbMessageById: () => () => mockStoreMessage,
  },
  messageStateSelectors: {
    isAssistantGroupItemGenerating: () => () => mockIsGenerating,
  },
  useConversationStore: (selector: (state: unknown) => unknown) =>
    selector({ displayMessages: mockDisplayMessages, setScrollState: vi.fn() }),
}));

type UseMarkdownArgs = [id: string, disableStreaming?: boolean, content?: string];

const useMarkdownMock = vi.fn((..._args: UseMarkdownArgs) => ({
  search: mockStoreMessage?.search,
}));

vi.mock('../useMarkdown', () => ({
  useMarkdown: (...args: UseMarkdownArgs) => useMarkdownMock(...args),
}));

describe('MessageContent', () => {
  afterEach(() => {
    cleanup();
    useMarkdownMock.mockClear();
    mockStoreContent = 'original full content';
    mockStoreHasTools = true;
    mockIsGenerating = false;
    mockDisplayMessages = [];
    mockRehypePlugins = undefined;
    mockStoreMessage = { createdAt: 1000 };
  });

  it('renders explicit content override instead of the same-id store content', () => {
    render(
      <MessageContent contentOverride="lead sentence" hasToolsOverride={false} id="block-1" />,
    );

    expect(screen.getByTestId('markdown')).toHaveTextContent('lead sentence');
    expect(screen.queryByText('original full content')).not.toBeInTheDocument();
  });

  it('keeps the store subscription path when no override is provided', () => {
    render(<MessageContent id="block-1" />);

    expect(screen.getByTestId('markdown')).toHaveTextContent('original full content');
  });

  it('shows an evidence warning when the law lookup failed and no source is available', () => {
    mockStoreMessage = { search: { publicLaw: { status: 'failed' } } };
    mockStoreHasTools = false;

    render(<MessageContent id="block-1" />);

    expect(screen.getByText('publicLawSearch.unverified')).toBeVisible();
    expect(
      screen.queryByRole('region', { name: 'publicLawSearch.sources' }),
    ).not.toBeInTheDocument();
  });

  it('renders grouped and linked web citations with every cited source and no extra brackets', () => {
    const profile = 'https://university.example/profile';
    const other = 'https://university.example/other';
    const later = 'https://university.example/later';
    const results = [
      'Official academic profile',
      'Uncited result',
      'Faculty board',
      'Institute',
      'Physics faculty',
      'Specialty',
      'Uncited news',
    ].map((title, index) => ({
      title,
      url: index === 0 ? profile : index === 1 ? other : `https://university.example/${index + 1}`,
    }));
    const searchBlock = (id: string, results: { title: string; url: string }[]) => ({
      content: '',
      id,
      tools: [
        {
          apiName: 'search',
          arguments: '{}',
          id: `call-${id}`,
          identifier: 'lobe-web-browsing',
          result: {
            content: null,
            id: `result-${id}`,
            state: {
              referenceSources: results.map((result, index) => ({
                ...result,
                citationNumber: index + 1,
              })),
            },
          },
          type: 'builtin' as const,
        },
      ],
    });
    mockDisplayMessages = [
      {
        children: [
          searchBlock('search-before', results),
          { content: '', id: 'block-1' },
          searchBlock('search-after', [{ title: 'Later result', url: later }]),
        ],
        content: '',
        createdAt: 1000,
        id: 'group-1',
        role: 'assistantGroup',
      },
    ];
    mockStoreContent = `Academic profile [[1], [3]]. Specialty [[1], [4](${results[3].url}), [6]]. Physics [[5]]. Future [2](${later}).`;
    mockStoreHasTools = false;

    const { rerender } = render(<MessageContent id="block-1" />);

    const references = within(screen.getByRole('region', { name: 'publicLawSearch.sources' }));
    expect(
      references
        .getAllByRole('listitem')
        .map((item) => item.querySelector('summary > span')?.textContent),
    ).toEqual(['[1]', '[3]', '[4]', '[5]', '[6]']);
    const toggle = references.getByRole('switch', { name: 'publicLawSearch.showAllResults' });
    expect(toggle).not.toBeChecked();
    expect(references.queryByText('Uncited result')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(references.getAllByRole('listitem')).toHaveLength(7);
    expect(references.getByText('Uncited result')).toBeInTheDocument();
    expect(references.getByText('Uncited news')).toBeInTheDocument();
    expect(references.queryByText('Later result')).not.toBeInTheDocument();
    fireEvent.click(toggle);

    const parser = remark()
      .use(remarkGfm)
      .use(remarkRehype)
      .use(mockRehypePlugins ?? []);
    const tree = parser.runSync(parser.parse(mockStoreContent));
    const numbers: number[] = [];
    let visibleText = '';
    visit(tree, 'element', (node) => {
      if (node.tagName === 'web-source-citation')
        numbers.push(Number(node.properties.referenceNumber));
    });
    visit(tree, 'text', (node) => {
      visibleText += node.value;
    });
    expect(numbers).toEqual([1, 3, 1, 4, 6, 5]);
    expect(visibleText).toBe(
      'Academic profile [1], [3]. Specialty [1], [4], [6]. Physics [5]. Future 2.',
    );

    rerender(<MessageContent contentOverride="Answer with no inline citation." id="block-1" />);
    expect(references.getByText('publicLawSearch.noCitations')).toBeInTheDocument();
    expect(references.queryAllByRole('listitem')).toHaveLength(0);
    fireEvent.click(toggle);
    expect(references.getAllByRole('listitem')).toHaveLength(7);
    expect(references.queryByText('Later result')).not.toBeInTheDocument();
  });

  it('adds uncited legal excerpts in all-results mode and preserves the cited anchor', () => {
    mockStoreHasTools = false;
    mockStoreContent = 'See [1](/public-documents/fixture-law).';
    const document = { documentId: 'fixture-law', identity: '01/2026', title: 'Legal document' };
    mockStoreMessage = {
      search: {
        publicLaw: {
          references: [
            { ...document, articlePath: ['Điều 1'], excerpts: ['Cited excerpt'], number: 1 },
            {
              ...document,
              articlePath: ['Điều 2'],
              excerpts: ['Uncited excerpt', 'Another excerpt from Điều 2'],
              number: 2,
            },
          ],
          status: 'found',
        },
      },
    };
    render(<MessageContent id="block-1" />, { wrapper: MemoryRouter });

    const references = within(screen.getByRole('region', { name: 'publicLawSearch.sources' }));
    expect(references.getAllByRole('listitem')).toHaveLength(1);
    const toggle = references.getByRole('switch', { name: 'publicLawSearch.showAllResults' });
    fireEvent.click(toggle);
    expect(references.getAllByRole('listitem')).toHaveLength(2);
    expect(references.getByText('[1]').closest('details')).toHaveAttribute(
      'id',
      'law-reference-block-1-1',
    );
    expect(references.queryByText('[2]')).not.toBeInTheDocument();
    expect(references.queryByText('Uncited excerpt')).not.toBeInTheDocument();
    const details = references.getByText('Điều 2, Legal document').closest('details')!;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(references.getByText('Another excerpt from Điều 2')).toBeInTheDocument();
    expect(references.getByRole('link', { name: 'publicLawSearch.openDocument' })).toHaveAttribute(
      'href',
      '/public-documents/fixture-law',
    );
  });

  it('puts the provision and law together in each expandable citation row', () => {
    mockStoreHasTools = false;
    mockStoreContent =
      'See [1](/public-documents/fixture-law) and [3](/public-documents/fixture-law).';
    const document = {
      documentId: 'fixture-law',
      identity: '100/2015/QH13',
      title: 'Bộ luật Hình sự số 100/2015/QH13',
    };
    mockStoreMessage = {
      search: {
        publicLaw: {
          references: [
            ...['a', 'b', 'c'].map((point, index) => ({
              ...document,
              articlePath: ['Chương I', 'Điều 3. Nguyên tắc xử lý'],
              chunkId: `point-${point}`,
              excerpts: [`Excerpt from point ${point}`],
              hierarchyPath: [
                document.title,
                'Chương I',
                'Điều 3. Nguyên tắc xử lý',
                'Khoản 1. Đối với người phạm tội',
                `Điểm ${point}`,
              ],
              number: index + 1,
            })),
            {
              articlePath: ['Điều 3'],
              chunkId: 'another-law-point',
              documentId: 'another-law',
              excerpts: ['Point in a separate document'],
              hierarchyPath: ['Another document', 'Điều 3', 'Khoản 1', 'Điểm a'],
              identity: '02/2026',
              number: 4,
              title: 'Another document',
            },
          ],
          status: 'found',
        },
      },
    };
    render(<MessageContent id="block-1" />, { wrapper: MemoryRouter });

    const refs = within(screen.getByRole('region', { name: 'publicLawSearch.sources' }));
    const toggle = refs.getByRole('switch', { name: 'publicLawSearch.showAllResults' });
    expect(toggle).not.toBeChecked();
    expect(refs.queryAllByRole('heading')).toHaveLength(0);
    const label = (point: string) => `Điểm ${point} Khoản 1 Điều 3, ${document.title}`;
    expect(refs.getByText(label('a'))).toBeInTheDocument();
    expect(refs.queryByText(label('b'))).not.toBeInTheDocument();
    expect(refs.queryByText('Excerpt from point c')).not.toBeInTheDocument();
    const citedPoint = refs.getByText('[3]').closest('details')!;
    expect(citedPoint).toHaveAttribute('id', 'law-reference-block-1-3');
    expect(within(citedPoint).getByText(label('c'))).toBeInTheDocument();
    citedPoint.open = true;
    fireEvent(citedPoint, new Event('toggle'));

    fireEvent.click(toggle);
    expect(refs.getByText(label('b'))).toBeInTheDocument();
    expect(refs.getByText('Điểm a Khoản 1 Điều 3, Another document')).toBeInTheDocument();
    expect(refs.queryAllByRole('heading')).toHaveLength(0);
    expect(refs.queryByText('[2]')).not.toBeInTheDocument();
    expect(refs.getByText(label('c')).closest('details')).toBe(citedPoint);
    expect(within(citedPoint).getByText('Excerpt from point c')).toBeInTheDocument();
    expect(within(citedPoint).queryByText('Excerpt from point a')).not.toBeInTheDocument();
  });

  it('disables markdown streaming when the block already has tools below the text', () => {
    render(<MessageContent hasToolsOverride contentOverride="lead sentence" id="block-1" />);

    expect(useMarkdownMock).toHaveBeenCalledWith('block-1', true, 'lead sentence');
  });

  it('keeps markdown streaming enabled when the block has no tools and is not disabled', () => {
    render(
      <MessageContent contentOverride="lead sentence" hasToolsOverride={false} id="block-1" />,
    );

    expect(useMarkdownMock).toHaveBeenCalledWith('block-1', false, 'lead sentence');
  });

  it('disables markdown streaming when disableStreaming is set even without tools', () => {
    render(
      <MessageContent
        disableStreaming
        contentOverride="lead sentence"
        hasToolsOverride={false}
        id="block-1"
      />,
    );

    expect(useMarkdownMock).toHaveBeenCalledWith('block-1', true, 'lead sentence');
  });

  it('renders multimodal image parts instead of the raw serialized JSON', () => {
    const imageUrl = 'https://example.com/apple.png';
    mockStoreContent = JSON.stringify([{ image: imageUrl, type: 'image' }]);
    mockStoreHasTools = false;
    mockStoreMessage = { createdAt: 1000, metadata: { isMultimodal: true } };

    render(<MessageContent id="block-1" />);

    expect(screen.getByTestId('rich-content').querySelector('img')).toHaveAttribute(
      'src',
      imageUrl,
    );
    expect(screen.queryByTestId('markdown')).not.toBeInTheDocument();
  });

  describe('a bot that chose not to reply', () => {
    it('renders NO_REPLY:<reason> as the decision with its reason, not the raw token', () => {
      mockStoreContent = 'NO_REPLY:not_addressed';
      mockStoreHasTools = false;

      render(<MessageContent id="block-1" />);

      expect(screen.getByTestId('no-reply-notice')).toHaveTextContent(
        'noReply.title · noReply.reason.not_addressed',
      );
      expect(screen.queryByTestId('markdown')).not.toBeInTheDocument();
    });

    it('renders a bare NO_REPLY as the decision without a reason', () => {
      mockStoreContent = 'NO_REPLY';
      mockStoreHasTools = false;

      render(<MessageContent id="block-1" />);

      expect(screen.getByTestId('no-reply-notice')).toHaveTextContent(/^noReply\.title$/);
      expect(screen.queryByTestId('markdown')).not.toBeInTheDocument();
    });

    it('keeps rendering text that merely mentions NO_REPLY as markdown', () => {
      mockStoreContent = 'I answer NO_REPLY:not_addressed when a message is not for me.';
      mockStoreHasTools = false;

      render(<MessageContent id="block-1" />);

      expect(screen.getByTestId('markdown')).toHaveTextContent(mockStoreContent);
      expect(screen.queryByTestId('no-reply-notice')).not.toBeInTheDocument();
    });

    it('keeps the raw text while the message is still generating', () => {
      mockStoreContent = 'NO_REPLY';
      mockStoreHasTools = false;
      mockIsGenerating = true;

      render(<MessageContent id="block-1" />);

      expect(screen.getByTestId('markdown')).toHaveTextContent('NO_REPLY');
      expect(screen.queryByTestId('no-reply-notice')).not.toBeInTheDocument();
    });

    it('keeps the raw text when the block also has tool calls to show', () => {
      mockStoreContent = 'NO_REPLY';
      mockStoreHasTools = true;

      render(<MessageContent id="block-1" />);

      expect(screen.getByTestId('markdown')).toHaveTextContent('NO_REPLY');
      expect(screen.queryByTestId('no-reply-notice')).not.toBeInTheDocument();
    });
  });
});
