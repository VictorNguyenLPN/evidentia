import { describe, expect, it } from 'vitest';

import { SettingsTabs } from '@/store/global/initialState';

import { getSettingsIndexUrl } from './settingsIndexUrl';

const item = (key: SettingsTabs, href?: string) => ({ href, icon: undefined, key, label: key });

const groups = [
  { items: [item(SettingsTabs.Profile)] },
  { items: [item(SettingsTabs.Plans), item(SettingsTabs.Usage)] },
  { items: [item(SettingsTabs.Provider)] },
];

describe('getSettingsIndexUrl', () => {
  it('opens the first tab in the unified settings list', () => {
    expect(getSettingsIndexUrl(groups)).toBe('/settings/profile');
  });

  it('opens the provider list when Provider is the first tab', () => {
    expect(getSettingsIndexUrl(groups.slice(2))).toBe('/settings/provider/all');
  });

  it('skips an item with an external link', () => {
    const withLink = [
      {
        items: [item(SettingsTabs.Plans, '/elsewhere'), item(SettingsTabs.Usage)],
      },
    ];

    expect(getSettingsIndexUrl(withLink)).toBe('/settings/usage');
  });

  it('falls back to Profile when no in-section tab is available', () => {
    expect(getSettingsIndexUrl([{ items: [item(SettingsTabs.Plans, '/elsewhere')] }])).toBe(
      '/settings/profile',
    );
    expect(getSettingsIndexUrl([])).toBe('/settings/profile');
  });
});
