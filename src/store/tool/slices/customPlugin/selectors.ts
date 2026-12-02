import { type ToolStoreState } from '../../initialState';
import { pluginHelpers } from '../../utils';

const isCustomPlugin = (id: string) => (s: ToolStoreState) =>
  pluginHelpers.isCustomPlugin(id, s.installedPlugins);

export const customPluginSelectors = {
  isCustomPlugin,
};
