import { ModalHost } from '@lobehub/ui';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { openPublicLawIngestModal } from './PublicLawIngestModal';

const fetchModels = vi.hoisted(() => vi.fn());
vi.mock('@/store/admin/action', () => ({
  adminActions: { fetchPublicLawEmbeddingModels: fetchModels },
}));

it('only offers embedding models after an explicit fetch and clears them when credentials change', async () => {
  fetchModels.mockResolvedValue(['text-embedding-3-small']);
  const onStart = vi.fn();
  const user = userEvent.setup();
  render(<ModalHost />);
  act(() => {
    openPublicLawIngestModal({
      onStart,
      providers: [{ id: 'openai', name: 'OpenAI' }],
    });
  });

  const provider = screen.getByRole('combobox');
  const modelPlaceholder = 'admin.db.selectFetchedModel';
  const start = () => screen.getByRole('button', { name: 'admin.db.startIngest' });
  expect(screen.queryByLabelText('providerModels.config.apiKey.title')).toBeNull();
  await user.click(provider);
  await user.click(await screen.findByRole('option', { name: 'OpenAI' }));
  const apiKey = screen.getByLabelText('providerModels.config.apiKey.title');
  await user.type(apiKey, 'local-test-key');
  expect(fetchModels).not.toHaveBeenCalled();
  expect(screen.queryByText(modelPlaceholder)).toBeNull();

  await user.click(screen.getByRole('button', { name: 'admin.db.fetchEmbeddingModels' }));
  await user.click(await screen.findByText(modelPlaceholder));
  await user.click(await screen.findByRole('option', { name: 'text-embedding-3-small' }));
  expect(fetchModels).toHaveBeenCalledExactlyOnceWith({
    apiKey: 'local-test-key',
    provider: 'openai',
  });
  expect(start()).toBeEnabled();

  await user.type(apiKey, '-updated');
  expect(screen.getAllByRole('combobox')).toHaveLength(1);
  expect(start()).toBeDisabled();
  expect(fetchModels).toHaveBeenCalledOnce();
  expect(onStart).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'menu.addCustomProvider' }));
  expect(screen.getByLabelText('admin.db.customProviderURL')).toBeVisible();
  expect(screen.getByLabelText('providerModels.config.apiKey.title')).toHaveValue('');
  await user.click(screen.getByRole('button', { name: 'cancel' }));
});
