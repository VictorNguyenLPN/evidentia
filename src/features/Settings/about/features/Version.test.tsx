import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Version } from './Version';

const state = vi.hoisted(() => ({
  error: undefined as Error | undefined,
  hasNewVersion: false,
  openChangelog: vi.fn(),
  recheck: vi.fn(),
}));

vi.mock('./appVersion', () => ({ APP_VERSION: '0.2.0-beta.7' }));
vi.mock('@/components/Branding', () => ({ ProductLogo: () => null }));
vi.mock('@/components/ChangelogModal', () => ({ openChangelogModal: state.openChangelog }));
vi.mock('@/const/url', () => ({
  ABOUT: '',
  CHANGELOG_URL: '',
  MANUAL_UPGRADE_URL: 'https://example.test/upgrade',
}));
vi.mock('@/features/User/UserPanel/useNewVersion', () => ({
  useNewVersion: () => state.hasNewVersion,
}));
vi.mock('@/store/global', () => ({
  useGlobalStore: (selector: (s: unknown) => unknown) =>
    selector({
      latestVersion: '1.1.0',
      serverVersion: undefined,
      useCheckLatestVersion: () => ({
        error: state.error,
        isValidating: false,
        mutate: state.recheck,
      }),
      useCheckServerVersion: () => {},
    }),
}));
vi.mock('@/store/serverConfig', () => ({
  featureFlagsSelectors: () => ({ enableCheckUpdates: true }),
  useServerConfigStore: (selector: (s: unknown) => unknown) =>
    selector({ canAccessDevDock: false }),
}));

describe('Web About version', () => {
  beforeEach(() => {
    state.error = undefined;
    state.hasNewVersion = false;
    state.openChangelog.mockReset();
    state.recheck.mockReset();
  });

  it('shows the installed Web build version and product attribution', () => {
    render(<Version />);
    expect(screen.getByText('v0.2.0-beta.7')).toBeInTheDocument();
    expect(
      screen.getByText(/Vietnamese Legal AI Agentic System · Developed from LobeHub/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'checkForUpdates' })).toBeNull();
  });

  it('opens the shared changelog modal without an external changelog URL', () => {
    render(<Version />);
    fireEvent.click(screen.getByRole('button', { name: 'changelog' }));
    expect(state.openChangelog).toHaveBeenCalledOnce();
  });

  it('offers a retry when the release check fails', () => {
    state.error = new Error('offline');
    render(<Version />);
    fireEvent.click(screen.getByRole('button', { name: 'checkForUpdates' }));
    expect(state.recheck).toHaveBeenCalledTimes(1);
  });

  it('links to the configured manual update instructions for a new release', () => {
    state.hasNewVersion = true;
    render(<Version />);
    expect(screen.getByRole('link', { name: 'upgradeVersion.action' })).toHaveAttribute(
      'href',
      'https://example.test/upgrade',
    );
  });
});
