import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { About } from './About';

vi.mock('./Version', () => ({
  Version: () => null,
}));

vi.mock('./UpdateChannel', () => ({
  UpdateChannel: () => null,
}));

describe('About', () => {
  it('renders GitHub as an active link, 4 disabled placeholder social cards, and support email', () => {
    render(<About />);

    const githubLink = screen.getByText('GitHub', { selector: 'div' }).closest('a');
    expect(githubLink).toHaveAttribute('href', 'https://github.com/VictorNguyenLPN/evidentia');

    for (const label of ['officialSite', 'Discord', 'YouTube', 'Hugging Face']) {
      const card = screen.getByText(label, { selector: 'div' });
      expect(card).toHaveAttribute('aria-disabled', 'true');
      expect(card.closest('a')).toBeNull();
    }

    const supportLink = screen.getByRole('link', { name: 'mail.support' });
    expect(supportLink).toHaveAttribute('href', 'mailto:nqhuy.aie@gmail.com');
  });
});
