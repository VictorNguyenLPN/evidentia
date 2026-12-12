import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { LegalRouteGuard } from './LegalRouteGuard';

const state = vi.hoisted(() => ({ loaded: true, initialized: false }));
vi.mock('@/store/serverConfig', () => ({
  useServerConfigStore: (selector: (s: unknown) => unknown) =>
    selector({
      serverConfigLoaded: state.loaded,
      serverConfigInit: state.initialized,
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
              <LegalRouteGuard>
                <Retired />
              </LegalRouteGuard>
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
        <LegalRouteGuard>
          <div>Ready</div>
        </LegalRouteGuard>
      </MemoryRouter>,
    );
    expect(screen.queryByText('Ready')).toBeNull();
    state.loaded = true;
    rerender(
      <MemoryRouter>
        <LegalRouteGuard>
          <div>Ready</div>
        </LegalRouteGuard>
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
      <LegalRouteGuard>
        <div>Ready</div>
      </LegalRouteGuard>
    </MemoryRouter>,
  );
  expect(screen.queryByText('Ready')).toBeNull();
  expect(screen.getByRole('button')).toBeTruthy();
  state.loaded = true;
  state.initialized = false;
});

it.each([
  ['/?project=p&topic=old#last', '/?project=p&chat=old#last'],
  ['/team?topic=old&chat=new', '/team?chat=new'],
])('replaces the legacy chat query on %s', (entry, expected) => {
  const Address = () => {
    const { pathname, search, hash } = useLocation();
    return <output>{pathname + search + hash}</output>;
  };
  render(
    <MemoryRouter initialEntries={[entry]}>
      <LegalRouteGuard>
        <Address />
      </LegalRouteGuard>
    </MemoryRouter>,
  );
  expect(screen.getByText(expected)).toBeTruthy();
});
