import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useChatStore } from '@/store/chat';

import { ProjectDraft } from './ProjectDraft';

vi.mock('@/store/agent', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAgentStore: () => 'legal-agent',
}));
beforeEach(() => {
  act(() => useChatStore.getState().setPendingNewTopicDirectory());
});

describe('legal project draft', () => {
  it('stages the project immediately without creating an empty topic', () => {
    const activeTopicId = useChatStore.getState().activeTopicId;
    render(
      <ProjectDraft projectId="project-a">
        <div>Composer</div>
      </ProjectDraft>,
    );
    expect(useChatStore.getState().pendingNewTopicDirectory).toEqual({
      agentId: 'legal-agent',
      projectId: 'project-a',
    });
    expect(useChatStore.getState().activeTopicId).toBe(activeTopicId);
  });
  it('updates project membership on navigation and clears it when leaving', () => {
    const pane = render(
      <ProjectDraft projectId="project-a">
        <div>Composer</div>
      </ProjectDraft>,
    );
    pane.rerender(
      <ProjectDraft projectId="project-b">
        <div>Composer</div>
      </ProjectDraft>,
    );
    expect(useChatStore.getState().pendingNewTopicDirectory?.projectId).toBe('project-b');
    pane.unmount();
    expect(useChatStore.getState().pendingNewTopicDirectory).toBeUndefined();
  });
});
