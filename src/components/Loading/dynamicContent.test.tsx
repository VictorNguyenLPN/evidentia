import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { notifyChunkError } from '@/utils/chunkError';

import { dynamicContent } from './dynamicContent';

vi.mock('@/utils/chunkError', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notifyChunkError: vi.fn(),
}));

describe('dynamicContent', () => {
  it('shows loading only on first open and reuses the loaded module', async () => {
    const Body = ({ text }: { text: string }) => <p>{text}</p>;
    const pending = Promise.withResolvers<{ default: typeof Body }>();
    const load = vi.fn(() => pending.promise);
    const Content = dynamicContent(load);

    expect(load).not.toHaveBeenCalled();
    const first = render(<Content text="Loaded" />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();

    await act(async () => pending.resolve({ default: Body }));
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    first.unmount();

    render(<Content text="Opened again" />);
    expect(screen.getByText('Opened again')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    expect(load).toHaveBeenCalledOnce();
  });

  it('keeps the panel shell mounted on a failed chunk and invokes the existing recovery', async () => {
    const error = new TypeError('Failed to fetch dynamically imported module');
    const Content = dynamicContent(() => Promise.reject(error));
    render(
      <section>
        <h2>Panel title</h2>
        <Content />
      </section>,
      { onCaughtError: () => {} },
    );

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Panel title' })).toBeInTheDocument();
    expect(notifyChunkError).toHaveBeenCalledWith(error);
  });
});
