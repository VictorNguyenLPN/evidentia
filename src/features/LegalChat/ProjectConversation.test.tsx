import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProjectConversationGuard } from './ProjectConversation';

const fixture = vi.hoisted(() => ({
  topic: undefined as { id: string; projectId?: string } | undefined,
  topicError: undefined as unknown,
  projectError: undefined as unknown,
}));
const sync = () => ({ isHydrated: true, isValidating: false, revalidate: vi.fn() });
vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
}));
vi.mock('@/store/project', () => ({
  useCurrentProjectDetail: (id?: string) =>
    id ? { project: { id, name: 'Project A' } } : undefined,
  useProjectStore: (selector: (state: unknown) => unknown) =>
    selector({ useFetchProjectDetail: () => ({ ...sync(), error: fixture.projectError }) }),
}));
vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (state: unknown) => unknown) =>
    selector({
      topic: fixture.topic,
      useFetchTopicDetail: () => ({ ...sync(), error: fixture.topicError }),
    }),
}));
vi.mock('@/store/chat/selectors', () => ({
  topicSelectors: { getTopicById: () => () => fixture.topic },
}));
vi.mock('./ProjectDraft', () => ({
  ProjectDraft: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/AsyncError', () => ({ AsyncError: () => <div>Request failed</div> }));
const Location = () => {
  const location = useLocation();
  return (
    <div data-testid="url">
      {location.pathname}
      {location.search}
    </div>
  );
};
const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ProjectConversationGuard>
        <div>Composer</div>
      </ProjectConversationGuard>
      <Location />
    </MemoryRouter>,
  );
beforeEach(() => {
  fixture.topic = undefined;
  fixture.topicError = undefined;
  fixture.projectError = undefined;
});

describe('legal project conversation membership', () => {
  it('opens the composer immediately for a project draft', () => {
    open('/?project=a');
    expect(screen.getByText('Composer')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('canonicalizes a topic to its actual project instead of reassigning it', async () => {
    fixture.topic = { id: 'chat', projectId: 'a' };
    open('/?project=b&topic=chat');
    await waitFor(() =>
      expect(screen.getByTestId('url').textContent).toBe('/team/?project=a&topic=chat'),
    );
  });
  it('keeps a standalone chat outside a requested project', async () => {
    fixture.topic = { id: 'chat' };
    open('/?project=b&topic=chat');
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/team/?topic=chat'));
  });
  it('blocks the composer when loading the owning project fails', () => {
    fixture.topic = { id: 'chat', projectId: 'a' };
    fixture.projectError = Object.assign(new Error('denied'), { status: 403 });
    open('/?project=a&topic=chat');
    expect(screen.getByText('Request failed')).toBeTruthy();
    expect(screen.queryByText('Composer')).toBeNull();
  });
  it('keeps the loaded chat when a background refresh fails', () => {
    fixture.topic = { id: 'chat', projectId: 'a' };
    fixture.topicError = new Error('offline');
    open('/?project=a&topic=chat');
    expect(screen.getByText('Request failed')).toBeTruthy();
    expect(screen.getByText('Composer')).toBeTruthy();
  });
});
