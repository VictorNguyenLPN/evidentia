import { MotionProvider } from '@lobehub/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { motion } from 'motion/react';
import { afterEach, expect, it, vi } from 'vitest';

import SearchResult from './index';

const { openToolUI } = vi.hoisted(() => ({ openToolUI: vi.fn() }));

vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => true }));
vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (state: { openToolUI: typeof openToolUI }) => unknown) =>
    selector({ openToolUI }),
}));
vi.mock('@/store/chat/selectors', () => ({
  chatToolSelectors: { isSearXNGSearching: () => () => false },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: { results: number }) => `${key}:${params?.results}`,
  }),
}));
vi.mock('./SearchResultItem', () => ({
  default: ({ title, url }: { title: string; url: string }) => <a href={url}>{title}</a>,
}));

afterEach(cleanup);

it('reveals the remaining results inline on narrow screens and lets the user hide them again', () => {
  const results = Array.from({ length: 7 }, (_, i) => ({
    content: '',
    engines: ['bing'],
    parsedUrl: 'example.com',
    score: 1,
    title: `Result ${i + 1}`,
    url: `https://example.com/${i + 1}`,
  }));
  render(
    <MotionProvider motion={motion}>
      <SearchResult
        editing={false}
        messageId="tool-result"
        pluginState={{ costTime: 0, query: 'test', resultNumbers: 7, results }}
        setEditing={vi.fn()}
      />
    </MotionProvider>,
  );

  expect(screen.getAllByRole('link')).toHaveLength(5);
  fireEvent.click(screen.getByRole('button', { name: 'search.viewMoreResults:2' }));
  expect(screen.getByRole('link', { name: 'Result 7' })).toBeTruthy();
  expect(openToolUI).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'messageLongCollapse.collapse:undefined' }));
  expect(screen.getAllByRole('link')).toHaveLength(5);
});
