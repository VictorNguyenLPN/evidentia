import { cleanup, renderHook } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mapFeatureFlagsEnvToState } from '@/config/featureFlags';
import { SettingsTabs } from '@/store/global/initialState';
import { initServerConfigStore, Provider } from '@/store/serverConfig/store';
import { useUserStore } from '@/store/user';

import { SettingsGroupKey, useCategory } from './useCategory';

const mocks = vi.hoisted(() => ({ codingPlans: false }));

vi.mock('@/business/client/hooks/useCodingPlansTab', () => ({
  useCodingPlansTab: () => (mocks.codingPlans ? { label: 'Business tab' } : null),
}));

vi.hoisted(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: vi.fn(() => null),
      removeItem: vi.fn(),
      setItem: vi.fn(),
    },
  });
});

const createWrapper = (showProvider: boolean, enableBusinessFeatures = false) => {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider
      createStore={() =>
        initServerConfigStore({
          serverConfig: { aiProvider: {}, enableBusinessFeatures, telemetry: {} },
          featureFlags: {
            ...mapFeatureFlagsEnvToState({
              provider_settings: true,
            }),
            showProvider,
          },
        })
      }
    >
      {children}
    </Provider>
  );

  return Wrapper;
};

const initialUserStoreState = useUserStore.getState();

afterEach(() => {
  cleanup();
  mocks.codingPlans = false;
  useUserStore.setState(initialUserStoreState, true);
});

describe('legal settings', () => {
  it('keeps only the legal product groups even when business features are enabled', () => {
    const { result } = renderHook(() => useCategory(), { wrapper: createWrapper(true, true) });
    expect(result.current.map((group) => group.key)).toEqual([
      SettingsGroupKey.Account,
      SettingsGroupKey.Agent,
      SettingsGroupKey.Data,
      SettingsGroupKey.System,
    ]);
    expect(result.current.flatMap((group) => group.items.map((item) => item.key))).toEqual([
      SettingsTabs.Profile,
      SettingsTabs.Appearance,
      SettingsTabs.Conversation,
      SettingsTabs.Hotkey,
      SettingsTabs.ServiceModel,
      SettingsTabs.Provider,
      SettingsTabs.Storage,
      SettingsTabs.Trash,
      SettingsTabs.About,
    ]);
  });
  it('lists personal provider connections under AI settings', () => {
    const { result } = renderHook(() => useCategory(), { wrapper: createWrapper(false) });
    expect(
      result.current.find(({ key }) => key === SettingsGroupKey.Agent)?.items.map(({ key }) => key),
    ).toContain(SettingsTabs.Provider);
  });
  it('omits hotkeys on mobile and the About entry when hidden', () => {
    const { result } = renderHook(() => useCategory(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <Provider
          createStore={() =>
            initServerConfigStore({
              isMobile: true,
              featureFlags: {
                ...mapFeatureFlagsEnvToState({}),
                hideDocs: true,
              },
            })
          }
        >
          {children}
        </Provider>
      ),
    });
    const keys = result.current.flatMap((group) => group.items.map((item) => item.key));
    expect(keys).not.toContain(SettingsTabs.Hotkey);
    expect(keys).not.toContain(SettingsTabs.About);
    expect(result.current.map((group) => group.key)).not.toContain(SettingsGroupKey.System);
  });
});
