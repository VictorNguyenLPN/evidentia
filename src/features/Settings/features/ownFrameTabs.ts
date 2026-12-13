import { SettingsTabs } from '@/store/global/initialState';

/**
 * Tabs that draw their own navigation header and container: the provider
 * split pane. Every other tab renders under the one shared header that shows
 * the tab title. Their skeletons provide a `Page` for the same reason.
 * (Skills and connectors moved to the Marketplace and draw their own frame there.)
 */
export const OWN_FRAME_TABS = new Set<string>([SettingsTabs.Provider]);

/**
 * Default width of the in-frame content column, so switching tabs
 * keeps the content edges in place. Card grids such as Devices fit their
 * columns to this width instead of spanning the pane.
 */
export const SETTINGS_CONTAINER_MAX_WIDTH = 1024;

export const SETTINGS_PROFILE_MAX_WIDTH = 800;

/**
 * Width of the Plans tab column. Its four plan cards side by side get about
 * 226px each in the shared 1024 column, which wraps prices and feature rows
 * on wide screens; 1280 gives each card about 290px.
 */
export const SETTINGS_PLANS_MAX_WIDTH = 1280;

/**
 * Tabs whose content spans the full pane, as on the workspace settings page:
 * the subscription account list, whose usage columns need the room.
 */
const FULL_WIDTH_SETTINGS_TABS = new Set<string>([SettingsTabs.SubscriptionAccounts]);

/**
 * Content column width shared by the settings page and its loading frame.
 */
export const getSettingsContainerMaxWidth = (tab: string): number | string => {
  if (FULL_WIDTH_SETTINGS_TABS.has(tab)) return '100%';
  if (tab === SettingsTabs.Profile) return SETTINGS_PROFILE_MAX_WIDTH;
  return tab === SettingsTabs.Plans ? SETTINGS_PLANS_MAX_WIDTH : SETTINGS_CONTAINER_MAX_WIDTH;
};
