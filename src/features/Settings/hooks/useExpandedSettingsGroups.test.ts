import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useExpandedSettingsGroups } from './useExpandedSettingsGroups';

const groups = [
  { items: [{ key: 'profile' }], key: 'account' },
  { items: [{ key: 'about' }, { key: 'labs' }], key: 'system' },
];

const setup = (activeTab: string) =>
  renderHook((tab: string) => useExpandedSettingsGroups(groups, tab), {
    initialProps: activeTab,
  });

describe('useExpandedSettingsGroups', () => {
  it('starts every group expanded on any page', () => {
    expect(setup('profile').result.current.expandedGroups).toEqual(['account', 'system']);
  });

  it('starts every group expanded on a deep link', () => {
    expect(setup('about').result.current.expandedGroups).toEqual(['account', 'system']);
  });

  it('reopens the group when navigation moves into it', () => {
    const { rerender, result } = setup('profile');
    act(() => result.current.onExpandedGroupsChange(['account']));

    rerender('labs');

    expect(result.current.expandedGroups).toEqual(['account', 'system']);
  });

  it('keeps a group the user collapsed on its own page closed', () => {
    const { result } = setup('about');

    act(() => result.current.onExpandedGroupsChange(['account']));

    expect(result.current.expandedGroups).toEqual(['account']);
  });

  it('opens the collapsed group when the active entry appears after first render', () => {
    const { rerender, result } = renderHook(
      (list: typeof groups) => useExpandedSettingsGroups(list, 'apikey'),
      { initialProps: groups },
    );

    act(() => result.current.onExpandedGroupsChange(['account']));
    expect(result.current.expandedGroups).toEqual(['account']);

    rerender([groups[0], { items: [{ key: 'apikey' }], key: 'system' }]);

    expect(result.current.expandedGroups).toEqual(['account', 'system']);
  });

  it('opens a group that appears after first render', () => {
    const { rerender, result } = renderHook(
      (list: typeof groups) => useExpandedSettingsGroups(list, 'profile'),
      { initialProps: groups },
    );

    rerender([...groups, { items: [{ key: 'storage' }], key: 'admin' }]);

    expect(result.current.expandedGroups).toEqual(['account', 'system', 'admin']);
  });
});
