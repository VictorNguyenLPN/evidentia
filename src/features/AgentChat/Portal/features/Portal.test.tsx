import { act, render, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { expect, it, vi } from 'vitest';

import { useChatStore } from '@/store/chat';

import { PortalPanel } from './Portal';

vi.mock(import('@lobehub/ui'), async (importOriginal) => ({
  ...(await importOriginal()),
  DraggablePanel: ({ children }: PropsWithChildren) => <div>{children}</div>,
  useResponsive: () => ({ lg: true }),
}));

vi.mock('@/features/AgentTasks/hooks/useTopicDrawerArtifactPortal', () => ({
  useTopicDrawerPortalHostViewType: () => null,
}));

vi.mock('@/features/Portal/usePortalPanelWidth', () => ({
  usePortalPanelWidth: () => ({ width: 400 }),
}));

vi.mock('@/store/chat', async () => {
  const { shallow } = await import('zustand/shallow');
  const { createWithEqualityFn } = await import('zustand/traditional');
  return { useChatStore: createWithEqualityFn(() => ({ showPortal: false }), shallow) };
});

vi.mock('@/store/chat/selectors', () => ({
  chatPortalSelectors: {
    showStandalonePortal: (state: { showPortal: boolean }) => state.showPortal,
  },
  portalThreadSelectors: { showThread: () => false },
}));

it('mounts content on the first portal opening and keeps it mounted when closed', () => {
  render(
    <PortalPanel>
      <div data-testid="portal-content">Details</div>
    </PortalPanel>,
  );
  expect(screen.queryByTestId('portal-content')).toBeNull();

  act(() => useChatStore.setState({ showPortal: true }));
  const content = screen.getByTestId('portal-content');
  expect(content).toBeVisible();

  act(() => useChatStore.setState({ showPortal: false }));
  expect(screen.getByTestId('portal-content')).toBe(content);
  expect(content).not.toBeVisible();
});
