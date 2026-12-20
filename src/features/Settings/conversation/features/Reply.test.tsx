/**
 * @vitest-environment happy-dom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type UserGeneralConfig } from '@/types/user/settings';

import { Reply } from './Reply';

const mocks = vi.hoisted(() => ({
  general: {} as { responseLanguage?: string },
  setSettings: vi.fn<(settings: { general: Partial<UserGeneralConfig> }) => Promise<void>>(),
  switchLocale: vi.fn(),
}));

vi.mock('@/features/ServiceModel/ChatUsageModePicker', () => ({
  ChatUsageModePicker: () => null,
}));

vi.mock('@/libs/swr/useCacheScope', () => ({ useCacheScope: () => 'user-test' }));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (state: unknown) => unknown) =>
    selector({
      builtinAgentReplica: { scope: 'user-test' },
      useInitBuiltinAgent: () => ({ isLoading: false }),
    }),
}));
vi.mock('@/store/agent/selectors', () => ({
  builtinAgentSelectors: { inboxAgentId: () => 'inbox' },
  chatConfigByIdSelectors: { isEnableSearchById: () => () => false },
}));

vi.mock('@/store/global', () => ({
  useGlobalStore: { getState: () => ({ switchLocale: mocks.switchLocale }) },
}));

vi.mock('@/store/user', () => ({
  useUserStore: (selector: (state: unknown) => unknown) =>
    selector({ isUserStateInit: true, setSettings: mocks.setSettings }),
}));
vi.mock('@/store/user/selectors', () => ({
  authSelectors: { isLogin: () => true },
  settingsSelectors: { currentSettings: () => ({ general: mocks.general }) },
}));

const chooseLanguage = async (label: string) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: 'settingCommon.responseLanguage.title' }));
  await user.click(await screen.findByRole('option', { name: label }));
  return user;
};

describe('Conversation language', () => {
  beforeEach(() => {
    mocks.general = {};
    mocks.setSettings.mockReset().mockResolvedValue(undefined);
    mocks.switchLocale.mockClear();
  });

  it('saves the reply language before switching the interface', async () => {
    let finishSaving!: () => void;
    mocks.setSettings.mockReturnValueOnce(new Promise<void>((resolve) => (finishSaving = resolve)));
    render(<Reply />);

    await chooseLanguage('Tiếng Việt');
    expect(mocks.setSettings).toHaveBeenCalledWith({ general: { responseLanguage: 'vi-VN' } });
    expect(mocks.switchLocale).not.toHaveBeenCalled();

    finishSaving();
    await waitFor(() => expect(mocks.switchLocale).toHaveBeenCalledExactlyOnceWith('vi-VN'));
  });

  it('uses the automatic reply preference and system interface locale together', async () => {
    mocks.general = { responseLanguage: 'vi-VN' };
    render(<Reply />);

    await chooseLanguage('settingCommon.responseLanguage.auto');

    expect(mocks.setSettings).toHaveBeenCalledWith({ general: { responseLanguage: '' } });
    expect(mocks.switchLocale).toHaveBeenCalledExactlyOnceWith('auto');
  });

  it('keeps the current interface on failure and switches it after retry', async () => {
    mocks.setSettings.mockRejectedValueOnce(new Error('Save failed'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<Reply />);
      const user = await chooseLanguage('简体中文');
      expect(mocks.switchLocale).not.toHaveBeenCalled();

      await user.click(await screen.findByRole('button', { name: 'autoSave.retry' }));

      expect(mocks.setSettings).toHaveBeenCalledTimes(2);
      expect(mocks.switchLocale).toHaveBeenCalledExactlyOnceWith('zh-CN');
    } finally {
      log.mockRestore();
    }
  });
});

it('shows and retries a failed retrieval save in the retrieval section', async () => {
  mocks.setSettings
    .mockReset()
    .mockRejectedValueOnce(new Error('Save failed'))
    .mockResolvedValue(undefined);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const user = userEvent.setup();
    render(<Reply />);

    await user.click(
      screen.getByRole('combobox', { name: 'settingConversation.publicLawSearch.title' }),
    );
    await user.click(
      await screen.findByRole('option', { name: 'settingConversation.publicLawSearch.keyword' }),
    );

    const retry = await screen.findByRole('button', { name: 'autoSave.retry' });
    const group = retry.closest('.lobe-form-form__group');
    expect(group).toContainElement(
      screen.getByText('settingConversation.searchAndRetrieval.title'),
    );
    expect(group).not.toContainElement(screen.getByText('settingConversation.reply.title'));

    await user.click(retry);
    expect(mocks.setSettings).toHaveBeenCalledTimes(2);
    expect(mocks.setSettings).toHaveBeenNthCalledWith(1, {
      general: { publicLawSearchMode: 'keyword' },
    });
    expect(mocks.setSettings).toHaveBeenNthCalledWith(2, {
      general: { publicLawSearchMode: 'keyword' },
    });
  } finally {
    log.mockRestore();
  }
});
