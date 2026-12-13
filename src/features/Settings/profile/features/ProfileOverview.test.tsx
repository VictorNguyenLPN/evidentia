import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { ProfileOverview } from './ProfileOverview';

const fixtures = vi.hoisted(() => ({
  activity: undefined as { count: number; date: string; level: number }[] | undefined,
  activityError: undefined as Error | undefined,
  duration: 125 as number | undefined,
  fetchActivity: vi.fn(),
  retryActivity: vi.fn(),
  workspaceId: null as string | null,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, values?: { count?: string; date?: string }) =>
      key === 'heatmaps.tooltipTokens' && values ? `${values.count} tokens on ${values.date}` : key,
  }),
}));
vi.mock('@/business/client/hooks/useActiveWorkspaceId', () => ({
  useActiveWorkspaceId: () => fixtures.workspaceId,
}));
vi.mock('@/features/User/UserAvatar', () => ({ UserAvatar: () => null }));
vi.mock('@/store/user', () => ({
  useUserStore: (selector: (state: unknown) => unknown) =>
    selector({ isSignedIn: true, user: { fullName: 'Profile fixture', username: 'fixture' } }),
}));
vi.mock('@/store/stats', () => ({
  statsActions: {
    useFetchHeatmap: (kind: string) => {
      fixtures.fetchActivity(kind);
      return { error: fixtures.activityError, revalidate: fixtures.retryActivity };
    },
    useFetchMaxTaskDuration: () => ({}),
  },
  statsSelectors: {
    maxTaskDuration: () => fixtures.duration,
    settledHeatmap: () => () => fixtures.activity,
  },
  useStatsStore: (selector: () => unknown) => selector(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  fixtures.activity = undefined;
  fixtures.activityError = undefined;
  fixtures.duration = 125;
  fixtures.workspaceId = null;
});

const metric = (name: string) => screen.getByText(`stats.heatmapStats.${name}`).nextElementSibling;

it('shows the signed-in identity and a compact summary of recorded activity', () => {
  fixtures.activity = [
    { count: 50, date: '2026-12-09', level: 1 },
    { count: 0, date: '2026-12-10', level: 0 },
    { count: 125, date: '2026-12-11', level: 2 },
    { count: 250, date: '2026-12-12', level: 4 },
    { count: 0, date: '2026-12-13', level: 0 },
  ];
  render(<ProfileOverview onEdit={vi.fn()} />);

  expect(screen.getByRole('heading', { name: 'Profile fixture' })).toBeVisible();
  expect(screen.getByText('@fixture')).toBeVisible();
  expect(metric('totalTokens')).toHaveTextContent('425');
  expect(metric('peakTokens')).toHaveTextContent('250');
  expect(metric('longestTask')).toHaveTextContent('2m 5s');
  expect(metric('longestStreak')).toHaveTextContent('2 days');
  expect(metric('currentStreak')).toHaveTextContent('2 days');
});

it('shows exact daily token counts when navigating or selecting a calendar cell', () => {
  fixtures.activity = [
    { count: 2345, date: '2026-12-12', level: 4 },
    { count: 0, date: '2026-12-13', level: 0 },
  ];
  render(<ProfileOverview onEdit={vi.fn()} />);

  const calendar = screen.getByRole('region', { name: 'heatmaps.tokenActivity' });
  expect(screen.getByRole('status')).toHaveTextContent('0 tokens on Dec 13, 2026');
  expect(new Set(fixtures.fetchActivity.mock.calls.map(([kind]) => kind))).toEqual(
    new Set(['tokens']),
  );

  const previousDay = calendar.querySelector('rect[data-date="2026-12-12"]')!;
  const revealDay = vi.fn();
  Object.defineProperty(previousDay, 'scrollIntoView', { value: revealDay });
  fireEvent.keyDown(calendar, { key: 'ArrowUp' });
  expect(screen.getByRole('status')).toHaveTextContent('2,345 tokens on Dec 12, 2026');
  expect(revealDay).toHaveBeenCalledOnce();

  fireEvent.click(calendar.querySelector('rect[data-date="2026-12-13"]')!);
  expect(screen.getByRole('status')).toHaveTextContent('0 tokens on Dec 13, 2026');
});

it('preserves the duration and allows retrying a failed token read', () => {
  fixtures.activityError = new Error('Network error');
  render(<ProfileOverview onEdit={vi.fn()} />);

  expect(metric('totalTokens')).toHaveTextContent('—');
  expect(metric('longestTask')).toHaveTextContent('2m 5s');
  expect(screen.queryByRole('region', { name: 'heatmaps.tokenActivity' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));
  expect(fixtures.retryActivity).toHaveBeenCalledOnce();
});

it('keeps workspace-scoped activity out of the personal profile summary', () => {
  fixtures.workspaceId = 'workspace-a';
  render(<ProfileOverview onEdit={vi.fn()} />);

  expect(screen.getByRole('heading', { name: 'Profile fixture' })).toBeVisible();
  expect(screen.queryByText('stats.heatmapStats.totalTokens')).not.toBeInTheDocument();
  expect(fixtures.fetchActivity).not.toHaveBeenCalled();
});
