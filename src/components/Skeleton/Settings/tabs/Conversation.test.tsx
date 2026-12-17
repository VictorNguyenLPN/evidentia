import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ConversationSkeleton } from './Conversation';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    ready: true,
    t: (key: string) => key,
  }),
}));

it('keeps the reply settings in order and the rename toggle in its own section while loading', () => {
  render(<ConversationSkeleton.Body />);

  const [replySection, titlesSection] = screen.getAllByTestId('settings-form-skeleton');
  const reply = within(replySection);
  const mode = reply.getByText('chatUsageMode.title');
  const language = reply.getByText('settingCommon.responseLanguage.title');
  const webSearch = reply.getByText('settingConversation.webSearch.title');
  const autoScroll = reply.getByText('settingChatAppearance.autoScrollOnStreaming.title');

  expect(mode).toBeVisible();
  expect(mode.compareDocumentPosition(language) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(
    language.compareDocumentPosition(webSearch) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    webSearch.compareDocumentPosition(autoScroll) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(reply.queryByText('settingConversation.chatTitles.rename.title')).toBeNull();
  expect(within(titlesSection).getByText('settingConversation.chatTitles.title')).toBeVisible();
  expect(
    within(titlesSection).getByText('settingConversation.chatTitles.rename.title'),
  ).toBeVisible();
});
