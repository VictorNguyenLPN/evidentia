import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ConversationSkeleton } from './Conversation';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    ready: true,
    t: (key: string) => key,
  }),
}));

it('keeps Replies, Search & Retrieval, and Chat Titles in order while loading', () => {
  render(<ConversationSkeleton.Body />);

  const [replySection, retrievalSection, titlesSection] =
    screen.getAllByTestId('settings-form-skeleton');
  const reply = within(replySection);
  const mode = reply.getByText('chatUsageMode.title');
  const language = reply.getByText('settingCommon.responseLanguage.title');
  const autoScroll = reply.getByText('settingChatAppearance.autoScrollOnStreaming.title');

  expect(mode).toBeVisible();
  expect(mode.compareDocumentPosition(language) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(
    language.compareDocumentPosition(autoScroll) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  const retrieval = within(retrievalSection);
  expect(retrieval.getByText('settingConversation.searchAndRetrieval.title')).toBeVisible();
  for (const row of ['webSearch', 'publicLawSearch', 'publicLawTopK']) {
    const label = `settingConversation.${row}.title`;
    expect(reply.queryByText(label)).toBeNull();
    expect(retrieval.getByText(label)).toBeVisible();
  }

  expect(reply.queryByText('settingConversation.chatTitles.rename.title')).toBeNull();
  expect(within(titlesSection).getByText('settingConversation.chatTitles.title')).toBeVisible();
  expect(
    within(titlesSection).getByText('settingConversation.chatTitles.rename.title'),
  ).toBeVisible();
});
