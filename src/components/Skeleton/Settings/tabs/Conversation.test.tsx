import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ReplySectionSkeleton } from './Conversation';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    ready: true,
    t: (key: string) => key,
  }),
}));

it('shows the AI usage mode above the response language while replies load', () => {
  render(<ReplySectionSkeleton />);

  const reply = within(screen.getByTestId('settings-form-skeleton'));
  const mode = reply.getByText('chatUsageMode.title');
  const language = reply.getByText('settingCommon.responseLanguage.title');

  expect(mode).toBeVisible();
  expect(mode.compareDocumentPosition(language) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
