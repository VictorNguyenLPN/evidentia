/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ProcessFold } from './ProcessFold';

vi.mock('@/styles/density', () => ({ useDensity: () => ({ compact: false }) }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { duration?: string }) =>
      options?.duration ? `${key} ${options.duration}` : key,
  }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('updates the processing time each second and freezes at the completed duration', () => {
  vi.useFakeTimers();
  const startedAt = Date.now();
  const { rerender } = render(<ProcessFold runningSince={startedAt}>Working</ProcessFold>);

  expect(screen.getByRole('button', { name: 'turnProcess.details 0s' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  expect(screen.getByRole('button', { name: 'turnProcess.details 2s' })).toBeInTheDocument();

  rerender(<ProcessFold durationText={'3s'}>Working</ProcessFold>);
  act(() => {
    vi.advanceTimersByTime(5000);
  });
  const summary = screen.getByRole('button', { name: 'turnProcess.processedIn 3s' });
  expect(summary).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(summary);
  expect(summary).toHaveAttribute('aria-expanded', 'true');
});
