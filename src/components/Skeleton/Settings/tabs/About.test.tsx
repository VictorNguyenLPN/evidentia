import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AboutSkeleton } from './About';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { changeLanguage: vi.fn(), language: 'en-US' },
    ready: true,
    t: (key: string) => key,
  }),
}));

vi.mock('@/store/serverConfig', () => ({
  useServerConfigStore: () => false,
}));

describe('AboutSkeleton', () => {
  it('matches the configured About branding, contact, legal, and analytics sections', () => {
    render(<AboutSkeleton.Body />);

    expect(screen.getByText('Evidentia')).toBeInTheDocument();
    expect(screen.getByTestId('about-skeleton-social-links').children).toHaveLength(1);
    expect(screen.getByText('contact')).toBeInTheDocument();
    expect(screen.getByText('mail.support')).toBeInTheDocument();
    expect(screen.queryByText('officialSite')).toBeNull();
    expect(screen.queryByText('mail.business')).toBeNull();

    expect(screen.queryByText('legal')).toBeNull();
    expect(screen.queryByText('terms')).toBeNull();
    expect(screen.queryByText('privacy')).toBeNull();

    expect(screen.getByText('analytics.title')).toBeInTheDocument();
  });
});
