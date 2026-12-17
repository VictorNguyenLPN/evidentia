import { ModalHost } from '@lobehub/ui';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { openPublicLawIngestModal } from './PublicLawIngestModal';

it('offers saved embedding models immediately and starts with the selected provider and model', async () => {
  const onStart = vi.fn();
  const user = userEvent.setup();
  render(<ModalHost />);
  act(() => {
    openPublicLawIngestModal({
      onStart,
      providers: [
        {
          id: 'openai',
          models: [{ id: 'text-embedding-3-small', name: 'Small embedding' }],
          name: 'OpenAI',
        },
        {
          id: 'custom-embeddings',
          models: [{ id: 'text-embedding-3-small', name: 'Custom embedding' }],
          name: 'Custom provider',
        },
      ],
    });
  });

  const provider = screen.getByRole('combobox', { name: 'admin.db.embeddingProvider' });
  const model = screen.getByRole('combobox', { name: 'admin.db.embeddingModel' });
  const start = screen.getByRole('button', { name: 'admin.db.startIngest' });
  expect(screen.queryByLabelText('providerModels.config.apiKey.title')).toBeNull();
  expect(start).toBeDisabled();

  await user.click(model);
  await user.click(await screen.findByRole('option', { name: 'Small embedding' }));
  expect(start).toBeEnabled();

  await user.click(provider);
  await user.click(await screen.findByRole('option', { name: 'Custom provider' }));
  expect(start).toBeDisabled();
  await user.click(model);
  expect(screen.queryByRole('option', { name: 'Small embedding' })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Custom embedding' }));
  await user.click(start);
  expect(onStart).toHaveBeenCalledExactlyOnceWith({
    model: 'text-embedding-3-small',
    provider: 'custom-embeddings',
  });
});

it('tells the admin where to enable a model when the catalog is empty', async () => {
  const user = userEvent.setup();
  render(<ModalHost />);
  act(() => {
    openPublicLawIngestModal({ onStart: vi.fn(), providers: [] });
  });

  expect(screen.getByText('admin.db.noEnabledEmbeddingModels')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'admin.db.startIngest' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'cancel' }));
});
