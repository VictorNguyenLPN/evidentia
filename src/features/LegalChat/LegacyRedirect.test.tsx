import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { LegacyLegalChatRedirect } from './LegacyRedirect';

vi.mock('@/store/agent', () => ({ useAgentStore: () => 'inbox-agent' }));
vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => null,
}));

const Target = () => {
  const { pathname, search } = useLocation();
  return (
    <div data-testid="target">
      {pathname}
      {search}
    </div>
  );
};

describe('legacy Evidentia chat URLs', () => {
  it.each([
    ['/agent/inbox/saved?thread=thread-1', '/?thread=thread-1&chat=saved'],
    ['/agent/inbox-agent/saved?thread=thread-1', '/?thread=thread-1&chat=saved'],
    ['/agent/inbox-agent?message=hello', '/?message=hello'],
    ['/agent/another-agent/saved?message=hello', '/'],
  ])('redirects %s to %s', (url, target) => {
    render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route element={<LegacyLegalChatRedirect />} path="/agent/:aid/:topicId?" />
          <Route element={<Target />} path="/" />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('target').textContent).toBe(target);
  });
});
