import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { About } from './About';

vi.mock('./Version', () => ({
  Version: () => null,
}));

describe('About', () => {
  it('shows configured social and support links', () => {
    render(<About />);

    const githubLink = screen.getByRole('link', { name: 'GitHub' });
    expect(githubLink).toHaveAttribute('href', 'https://github.com/VictorNguyenLPN/evidentia');

    expect(screen.getByRole('link', { name: 'officialSite' })).toHaveAttribute(
      'href',
      'https://evidentia.io.vn/',
    );

    for (const label of ['Discord', 'YouTube', 'Hugging Face']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }

    const supportLink = screen.getByRole('link', { name: 'mail.support' });
    expect(supportLink).toHaveAttribute('href', 'mailto:nqhuy.aie@gmail.com');
  });
});
