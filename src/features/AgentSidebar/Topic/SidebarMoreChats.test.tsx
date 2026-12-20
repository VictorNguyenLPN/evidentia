/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { SidebarMoreChats } from './SidebarMoreChats';

const state = vi.hoisted(() => ({
  error: undefined as unknown,
  hasMore: true,
  loading: false,
  loadMoreTopics: vi.fn(),
}));

vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (s: typeof state) => unknown) => selector(state),
}));

vi.mock('@/store/chat/selectors', () => ({
  topicSelectors: {
    hasMoreTopics: (s: typeof state) => s.hasMore,
    isExpandingPageSize: () => false,
    isLoadingMoreTopics: (s: typeof state) => s.loading,
    loadMoreTopicsError: (s: typeof state) => s.error,
  },
}));

vi.mock('@/features/NavPanel/density', () => ({
  useNavItemMetrics: () => ({ paddingInline: 8, rowHeight: 32 }),
}));

beforeEach(() => {
  state.error = undefined;
  state.hasMore = true;
  state.loading = false;
  state.loadMoreTopics.mockClear();
});

it('keeps the same focused action across loading, failure, and retry', () => {
  const { rerender } = render(<SidebarMoreChats />);
  const button = screen.getByRole('button', { name: 'topic.showMoreChats' });
  button.focus();
  fireEvent.click(button);

  state.loading = true;
  rerender(<SidebarMoreChats />);
  expect(button).toHaveAccessibleName('topic.loadingMoreChats');
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button).toHaveFocus();

  state.loading = false;
  state.error = new Error('request failed');
  rerender(<SidebarMoreChats />);
  expect(screen.getByRole('status')).toHaveTextContent('topic.loadMoreChatsError');
  expect(button).toHaveAccessibleName('error.retry');
  expect(button).toHaveFocus();
  fireEvent.click(button);
  expect(state.loadMoreTopics).toHaveBeenCalledTimes(2);
});

it('keeps the error visible when the request cannot be retried', () => {
  state.error = { status: 403 };
  render(<SidebarMoreChats />);
  expect(screen.getByRole('status')).toHaveTextContent('topic.loadMoreChatsError');
  expect(screen.queryByRole('button')).toBeNull();
});
