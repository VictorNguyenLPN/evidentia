/**
 * @vitest-environment happy-dom
 */
import type { MarkdownProps } from '@lobehub/ui';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { AnswerMarkdown } from './AnswerMarkdown';

vi.mock('@/features/Conversation/Markdown', () => ({
  MarkdownMessage: ({ animated, children, ref }: MarkdownProps) => (
    <article ref={ref}>
      {animated ? <div className="streamdown-animated">{children}</div> : <p>{children}</p>}
    </article>
  ),
}));

afterEach(cleanup);

it('reveals references after the response renderer has finished, even after generation ends', async () => {
  const references = <section aria-label="References" />;
  const { rerender } = render(
    <AnswerMarkdown animated generating references={references}>
      Answer [1]
    </AnswerMarkdown>,
  );
  expect(screen.getByText('Answer [1]')).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'References' })).not.toBeInTheDocument();

  rerender(
    <AnswerMarkdown animated references={references}>
      Answer [1]
    </AnswerMarkdown>,
  );
  expect(screen.queryByRole('region', { name: 'References' })).not.toBeInTheDocument();

  rerender(<AnswerMarkdown references={references}>Answer [1]</AnswerMarkdown>);
  await waitFor(() =>
    expect(screen.getByRole('region', { name: 'References' })).toBeInTheDocument(),
  );
});

it('shows references immediately with a static completed answer', () => {
  render(
    <AnswerMarkdown references={<section aria-label="References" />}>
      Saved answer [1]
    </AnswerMarkdown>,
  );

  expect(screen.getByRole('region', { name: 'References' })).toBeInTheDocument();
});
