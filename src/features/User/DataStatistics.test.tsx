import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DataStatistics } from './DataStatistics';

const { fetchCount } = vi.hoisted(() => ({ fetchCount: vi.fn() }));

vi.mock('@/store/serverConfig', () => ({
  useServerConfigStore: (selector: (state: { isMobile: boolean }) => unknown) =>
    selector({ isMobile: false }),
}));

vi.mock('@/store/stats', () => ({
  statsActions: { useFetchCount: fetchCount },
  statsSelectors: { count: (key: string) => () => ({ count: key === 'topics' ? 12 : 34 }) },
  useStatsStore: (selector: () => unknown) => selector(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('user panel statistics', () => {
  it('keeps topics and messages without displaying or fetching the agent count', () => {
    render(<DataStatistics />);
    expect(screen.getByText('dataStatistics.topics')).toBeVisible();
    expect(screen.getByText('dataStatistics.messages')).toBeVisible();
    expect(screen.queryByText('dataStatistics.sessions')).toBeNull();
    expect(fetchCount).toHaveBeenCalledWith('topics');
    expect(fetchCount).toHaveBeenCalledWith('messages');
    expect(fetchCount).not.toHaveBeenCalledWith('agents');
  });
});
