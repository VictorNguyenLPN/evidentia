import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ChangelogIndexItem } from '@/types/changelog';

import { ChangelogModalContent } from './ChangelogModalContent';

const state = vi.hoisted(() => ({
  data: undefined as ChangelogIndexItem[] | undefined,
  error: undefined as Error | undefined,
  isValidating: false,
  revalidate: vi.fn(),
}));

vi.mock('@/store/changelog', () => ({
  useChangelogIndex: () => state.data,
  useChangelogStore: (selector: (store: unknown) => unknown) =>
    selector({ useFetchChangelogIndex: () => state }),
}));
vi.mock('./ChangelogContent', () => ({
  ChangelogContent: ({ data }: { data: ChangelogIndexItem[] }) => (
    <div>{data.map((item) => item.id).join(',')}</div>
  ),
}));

describe('ChangelogModalContent', () => {
  beforeEach(() => {
    state.data = undefined;
    state.error = undefined;
    state.isValidating = false;
    state.revalidate.mockReset();
  });

  it('shows a settled empty state when the repository has no releases', () => {
    state.data = [];
    render(<ChangelogModalContent />);
    expect(screen.getByText('empty')).toBeInTheDocument();
  });

  it('renders release entries', () => {
    state.data = [{ date: '2026-12-06', id: 'v2.3.6', versionRange: ['2.3.6'] }];
    render(<ChangelogModalContent />);
    expect(screen.getByText('v2.3.6')).toBeInTheDocument();
    expect(screen.queryByText('empty')).not.toBeInTheDocument();
  });

  it('offers retry when GitHub fails before any release index has loaded', () => {
    state.error = new Error('Failed to fetch Evidentia releases (403)');
    render(<ChangelogModalContent />);
    fireEvent.click(screen.getByRole('button'));
    expect(state.revalidate).toHaveBeenCalledOnce();
    expect(screen.queryByText('empty')).not.toBeInTheDocument();
  });
});
