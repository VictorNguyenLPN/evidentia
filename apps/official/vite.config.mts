import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { lobeIconImports } from '../../plugins/vite/lobeIconImports';
import { lobeUiImports, lobeUiImportSources } from '../../plugins/vite/lobeUiImports';
import { stylexPlugin, stylexTokenModules } from '../../plugins/vite/stylex';

export default defineConfig({
  cacheDir: 'node_modules/.vite',
  optimizeDeps: {
    exclude: [...stylexTokenModules, ...lobeUiImportSources, '@lobehub/icons'],
    include: [
      '@lobehub/ui > use-sync-external-store/shim',
      '@lobehub/ui > use-sync-external-store/shim/with-selector',
    ],
  },
  plugins: [stylexPlugin(), react(), ...lobeIconImports(), ...lobeUiImports()],
  resolve: { tsconfigPaths: true },
});
