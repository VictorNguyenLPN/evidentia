import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import HomePage from './index';

vi.mock('@/features/LegalChat', () => ({ LegalChat: () => <div>Legal chat</div> }));

it('opens legal chat without loading a product-mode flag', () => {
  render(<HomePage />);
  expect(screen.getByText('Legal chat')).toBeInTheDocument();
});
