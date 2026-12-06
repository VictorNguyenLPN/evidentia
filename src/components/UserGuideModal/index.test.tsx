import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import commonLocale from '../../../packages/locales/src/default/common';
import { UserGuideContent } from './index';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (commonLocale as Record<string, string>)[key] ?? key,
  }),
}));

describe('UserGuideContent', () => {
  it('renders four readable steps for the main Evidentia workflows', () => {
    render(<UserGuideContent />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    for (const title of [
      'Start with a question',
      'Explore the shared law library',
      'Keep related work together',
      'Make the workspace comfortable',
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    expect(
      screen.getByText(/Check any citations against the original document/),
    ).toBeInTheDocument();
  });
});
