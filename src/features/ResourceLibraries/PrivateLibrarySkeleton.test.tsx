import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { PrivateItemLoading } from './PrivateLibrarySkeleton';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('offers a retry when a page stalls and returns to the loading state on retry', () => {
  vi.useFakeTimers();
  try {
    const retry = vi.fn(async () => {});
    render(<PrivateItemLoading canEdit id="docs_page" onRetry={retry} />);
    expect(screen.queryByRole('button', { name: 'retry' })).toBeNull();

    act(() => vi.advanceTimersByTime(12_000));
    expect(screen.getByRole('status')).toHaveTextContent('libraries.documentLoadingSlow');
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));

    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'retry' })).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
