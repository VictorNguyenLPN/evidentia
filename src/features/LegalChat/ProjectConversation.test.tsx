import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProjectConversationGuard } from './ProjectConversation';

const fixture = vi.hoisted(() => ({
  creatingTopicIds: [] as string[],
  fetchTopicDetail: vi.fn(),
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
      creatingTopicIds: fixture.creatingTopicIds,
      topic: fixture.topic,
      useFetchTopicDetail: (id?: string) => {
        fixture.fetchTopicDetail(id);
        return { ...sync(), error: id ? fixture.topicError : undefined };
      },
    }),
}));
vi.mock('@/store/chat/selectors', () => ({
  topicSelectors: { getTopicById: () => () => fixture.topic },
}));
vi.mock('./ProjectDraft', () => ({
  ProjectDraft: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('./ChatNavigation', () => ({ ChatNavigation: () => null }));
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
const route = (url: string) => (
  <MemoryRouter initialEntries={[url]}>
    <ProjectConversationGuard>
      {(hasSavedTopic) => (
        <>
          {hasSavedTopic && <header>Chat header</header>}
          <div>Composer</div>
        </>
      )}
    </ProjectConversationGuard>
    <Location />
  </MemoryRouter>
);
const open = (url: string) => render(route(url));
beforeEach(() => {
  fixture.creatingTopicIds = [];
  fixture.fetchTopicDetail.mockClear();
  fixture.topic = undefined;
  fixture.topicError = undefined;
  fixture.projectError = undefined;
});

describe('legal project conversation membership', () => {
  it('opens the composer immediately for a project draft', () => {
    open('/?project=a');
    expect(screen.getByText('Composer')).toBeTruthy();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });
  it('shows the chat header only when the first send has saved the topic', () => {
    const url = '/?chat=new-chat';
    fixture.topic = { id: 'new-chat' };
    fixture.creatingTopicIds = ['new-chat'];
    const view = open(url);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getByText('Composer')).toBeInTheDocument();
    expect(fixture.fetchTopicDetail).toHaveBeenLastCalledWith(undefined);

    fixture.creatingTopicIds = [];
    view.rerender(route(url));
    expect(screen.getByRole('banner')).toHaveTextContent('Chat header');
    expect(fixture.fetchTopicDetail).toHaveBeenLastCalledWith('new-chat');
  });
  it('canonicalizes a topic to its actual project instead of reassigning it', async () => {
    fixture.topic = { id: 'chat', projectId: 'a' };
    open('/?project=b&chat=chat');
    await waitFor(() =>
      expect(screen.getByTestId('url').textContent).toBe('/team/?project=a&chat=chat'),
    );
  });
  it('keeps a standalone chat outside a requested project', async () => {
    fixture.topic = { id: 'chat' };
    open('/?project=b&chat=chat');
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/team/?chat=chat'));
  });
  it('blocks the composer when loading the owning project fails', () => {
    fixture.topic = { id: 'chat', projectId: 'a' };
    fixture.projectError = Object.assign(new Error('denied'), { status: 403 });
    open('/?project=a&chat=chat');
    expect(screen.getByText('Request failed')).toBeTruthy();
    expect(screen.queryByText('Composer')).toBeNull();
  });
  it('keeps the loaded chat when a background refresh fails', () => {
    fixture.topic = { id: 'chat', projectId: 'a' };
    fixture.topicError = new Error('offline');
    open('/?project=a&chat=chat');
    expect(screen.getByText('Request failed')).toBeTruthy();
    expect(screen.getByText('Composer')).toBeTruthy();
  });
});
