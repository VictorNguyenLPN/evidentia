import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { LegalDemoRouteGuard } from './LegalDemoRouteGuard';

const state = vi.hoisted(() => ({ loaded: true, initialized: false, legalDemo: true }));
vi.mock('@/store/serverConfig', () => ({
  useServerConfigStore: (selector: (s: unknown) => unknown) =>
    selector({
      serverConfigLoaded: state.loaded,
      serverConfigInit: state.initialized,
      featureFlags: { isLegalDemo: state.legalDemo },
    }),
}));
vi.mock('@/spa/StaticLoadingHold', () => ({
  StaticLoadingHold: () => <div>Loading configuration</div>,
}));

it.each(['/image', '/team/group/group-1', '/settings/devices', '/agent/a/engine'])(
  'redirects %s without mounting its surface',
  (path) => {
    const retired = vi.fn(() => <div>Retired surface</div>);
    const Retired = retired;
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<div>Home</div>} path="/" />
          <Route
            path="*"
            element={
              <LegalDemoRouteGuard>
                <Retired />
              </LegalDemoRouteGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Home')).toBeTruthy();
    expect(retired).not.toHaveBeenCalled();
  },
);

describe('configuration hydration', () => {
  it('holds rendering until the deployment policy has loaded', () => {
    state.loaded = false;
    const { rerender } = render(
      <MemoryRouter>
        <LegalDemoRouteGuard>
          <div>Ready</div>
        </LegalDemoRouteGuard>
      </MemoryRouter>,
    );
    expect(screen.queryByText('Ready')).toBeNull();
    state.loaded = true;
    rerender(
      <MemoryRouter>
        <LegalDemoRouteGuard>
          <div>Ready</div>
        </LegalDemoRouteGuard>
      </MemoryRouter>,
    );
    expect(screen.getByText('Ready')).toBeTruthy();
  });
});

it('shows a retry action when deployment configuration fails to load', () => {
  state.loaded = false;
  state.initialized = true;
  render(
    <MemoryRouter>
      <LegalDemoRouteGuard>
        <div>Ready</div>
      </LegalDemoRouteGuard>
    </MemoryRouter>,
  );
  expect(screen.queryByText('Ready')).toBeNull();
  expect(screen.getByRole('button')).toBeTruthy();
  state.loaded = true;
  state.initialized = false;
});
