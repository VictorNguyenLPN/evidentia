import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import Layout from './index';

vi.mock('@/features/LegalChat/LegacyRedirect', () => ({
  LegacyLegalChatRedirect: () => <div>Legacy legal chat redirect</div>,
}));

it('always redirects old agent routes through the data-preserving legal redirect', () => {
  render(<Layout />);
  expect(screen.getByText('Legacy legal chat redirect')).toBeInTheDocument();
});
