import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { DevTools } from '@vitejs/devtools';
import type { PluginOption, ProxyOptions, ViteDevServer } from 'vite';
import { defineConfig, loadEnv, normalizePath } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

import { canvasRuntimeEntries } from './plugins/vite/canvasRuntime';
import { viteEnvRestartKeys } from './plugins/vite/envRestartKeys';
import { lobeUiImportSources } from './plugins/vite/lobeUiImports';
import { pnpmInstallCacheKey } from './plugins/vite/pnpmInstallCacheKey';
import {
  createSharedRolldownOutput,
  sharedModulePreload,
  sharedOptimizeDeps,
  sharedPwaGlobIgnores,
  sharedPwaRuntimeCaching,
  sharedRendererAlias,
  sharedRendererDedupe,
  sharedRendererDefine,
  sharedRendererPlugins,
} from './plugins/vite/sharedRendererConfig';
import { spaBootFeedback } from './plugins/vite/spaBootFeedback';
import { vercelSkewProtection } from './plugins/vite/vercelSkewProtection';
import { createViteWatchOptions } from './plugins/vite/watchOptions';
import { ADMIN_DEV_ORIGIN, ADMIN_PAGE_PATTERN } from './src/const/adminPaths';

const isAdmin = process.env.ADMIN === 'true';
const isMobile = !isAdmin && process.env.MOBILE === 'true';
const isAuth = !isAdmin && process.env.AUTH === 'true';
const mode = process.env.NODE_ENV === 'production' ? 'production' : 'development';

Object.assign(process.env, loadEnv(mode, process.cwd(), ''));

const disableCanvas = process.env.DISABLE_CANVAS === '1';

const isDev = process.env.NODE_ENV !== 'production';
const platform = isAuth ? 'auth' : isMobile ? 'mobile' : 'web';
const enableViteDevTools = process.env.LOBE_VITE_DEVTOOLS === 'true';
const adminRoot = path.resolve(__dirname, 'apps/admin');
const adminPort = new URL(ADMIN_DEV_ORIGIN).port;
const root = isAdmin ? adminRoot : __dirname;
const input = path.resolve(
  root,
  isAuth ? 'index.auth.html' : isMobile ? 'index.mobile.html' : 'index.html',
);
const backend =
  isAdmin && process.env.ADMIN_BACKEND_ORIGIN
    ? process.env.ADMIN_BACKEND_ORIGIN
    : `http://localhost:${process.env.PORT || 3010}`;
const backendProxy = isAdmin ? { changeOrigin: false, target: backend } : backend;
const adminDocumentProxy: ProxyOptions = {
  changeOrigin: false,
  configure(proxy) {
    proxy.on('error', (_error, _request, response) => {
      if (!('writeHead' in response) || response.headersSent || response.writableEnded) return;
      response
        .writeHead(502, {
          'Cache-Control': 'no-store',
          'Content-Type': 'text/plain; charset=utf-8',
        })
        .end('The Evidentia backend is unavailable. Start the backend and reload Admin.');
    });
  },
  target: backend,
};

export default defineConfig({
  base: isDev
    ? '/'
    : isAdmin
      ? '/_spa-admin/'
      : process.env.VITE_CDN_BASE || (isAuth ? '/_spa-auth/' : '/_spa/'),
  build: {
    // Next serves public assets; copying it also nests previous SPA builds into this build.
    copyPublicDir: false,
    modulePreload: sharedModulePreload,
    outDir: isAdmin ? 'dist/web' : isAuth ? 'dist/auth' : isMobile ? 'dist/mobile' : 'dist/desktop',
    reportCompressedSize: false,
    rolldownOptions: {
      ...(enableViteDevTools && { devtools: {} }),
      input,
      output: createSharedRolldownOutput({
        initialEntries: {
          main: input,
          // Mobile/auth have no Canvas consumer, so the plugin emits no runtime entries.
          ...(!isAuth && !isMobile && !disableCanvas && canvasRuntimeEntries),
        },
        strictExecutionOrder: true,
      }),
      preserveEntrySignatures: 'allow-extension',
    },
  },
  define: {
    ...sharedRendererDefine({ isMobile, isElectron: false }),
    ...(isAdmin && {
      'import.meta.env.VITE_ADMIN_MAIN_ORIGIN': JSON.stringify(process.env.APP_URL || backend),
    }),
  },
  experimental: {
    bundledDev: false,
  },
  resolve: {
    alias: sharedRendererAlias(),
    dedupe: isAdmin ? [...sharedRendererDedupe, 'react-router'] : sharedRendererDedupe,
    tsconfigPaths: true,
  },
  optimizeDeps: {
    ...sharedOptimizeDeps,
    // Web rewrites UI imports to individual modules. Forcing its root barrel
    // into the optimizer would still pre-bundle every deferred UI dependency.
    include: [
      ...sharedOptimizeDeps.include.filter((dependency) => dependency !== '@lobehub/ui'),
      // Excluded ESM UI modules still need their nested CommonJS shims optimized.
      '@lobehub/ui > use-sync-external-store/shim',
      '@lobehub/ui > use-sync-external-store/shim/with-selector',
      '@lobehub/ui > lru_map',
      '@lobehub/ui > style-to-js',
      '@lobehub/ui > @primer/octicons',
      '@lobehub/ui > extend',
      '@lobehub/ui > dayjs/plugin/advancedFormat.js',
      '@lobehub/ui > dayjs/plugin/customParseFormat.js',
      '@lobehub/ui > dayjs/plugin/localeData.js',
      '@lobehub/ui > dayjs/plugin/weekday.js',
      '@lobehub/ui > dayjs/plugin/weekOfYear.js',
      '@lobehub/ui > dayjs/plugin/weekYear.js',
    ],
    exclude: [...sharedOptimizeDeps.exclude, ...lobeUiImportSources, '@lobehub/icons'],
  },
  plugins: [
    isDev && pnpmInstallCacheKey(__dirname),
    spaBootFeedback(path.resolve(__dirname, 'index.html')),
    isAdmin &&
      isDev && {
        name: 'admin-dev-pages',
        configureServer(server: ViteDevServer) {
          server.middlewares.use((req, res, next) => {
            if (
              req.headers.host === `127.0.0.1:${adminPort}` ||
              req.headers.host === `[::1]:${adminPort}`
            ) {
              // Keep the browser on the host that owns the Admin session cookie.
              res.writeHead(307, { Location: `${ADMIN_DEV_ORIGIN}${req.url || '/'}` });
              res.end();
              return;
            }
            next();
          });
          server.middlewares.use('/index.auth.html', async (_req, res, next) => {
            try {
              // The shared auth entry lives outside the Admin Vite root.
              const entry = normalizePath(path.resolve(__dirname, 'src/spa/entry.auth.tsx'));
              const template = await readFile(path.resolve(__dirname, 'index.auth.html'), 'utf8');
              const html = await server.transformIndexHtml(
                '/index.auth.html',
                template.replace(
                  'src="/src/spa/entry.auth.tsx"',
                  `src="/@fs/${entry.replace(/^\//, '')}"`,
                ),
              );
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              res.end(html);
            } catch (error) {
              next(error);
            }
          });
        },
      },
    isMobile &&
      isDev && {
        name: 'mobile-runtime-html-dev-entry',
        enforce: 'pre' as const,
        configureServer(server: ViteDevServer) {
          server.middlewares.use((req, _res, next) => {
            const raw = req.url;
            if (!raw) return next();
            const q = raw.indexOf('?');
            const pathOnly = q === -1 ? raw : raw.slice(0, q);
            const search = q === -1 ? '' : raw.slice(q);
            if (pathOnly === '/' || pathOnly === '/index.html') {
              req.url = `/index.mobile.html${search}`;
            }
            next();
          });
        },
      },
    vercelSkewProtection(),
    viteEnvRestartKeys(['APP_URL']),
    enableViteDevTools &&
      DevTools({
        build: {
          withApp: true,
        },
      }),
    ...sharedRendererPlugins({ platform }),

    !isAuth &&
      !isAdmin &&
      VitePWA({
        injectRegister: null,
        manifest: false,
        registerType: 'prompt',
        workbox: {
          globIgnores: sharedPwaGlobIgnores,
          globPatterns: ['**/*.{js,css,html,woff2}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/admin(?:[/?]|$)/],
          runtimeCaching: [
            ...sharedPwaRuntimeCaching,
            {
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'google-fonts-stylesheets' },
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            },
            {
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: { maxAgeSeconds: 60 * 60 * 24 * 365, maxEntries: 30 },
              },
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            },
            {
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'image-assets',
                expiration: { maxAgeSeconds: 60 * 60 * 24 * 30, maxEntries: 100 },
              },
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico|avif)$/i,
            },
            {
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-cache',
                expiration: { maxAgeSeconds: 60 * 5, maxEntries: 50 },
              },
              urlPattern: /\/(api|trpc)\/.*/i,
            },
          ],
        },
      }),
  ].filter(Boolean) as PluginOption[],

  ...(isAdmin && {
    cacheDir: path.resolve(adminRoot, 'node_modules/.vite'),
    publicDir: path.resolve(__dirname, 'public'),
    root,
  }),
  server: {
    cors: !isAdmin,
    host: isAdmin ? 'localhost' : true,
    port: isAdmin
      ? Number(adminPort)
      : isMobile
        ? Number(process.env.MOBILE_SPA_PORT) || 3012
        : isAuth
          ? Number(process.env.AUTH_SPA_PORT) || 3013
          : Number(process.env.SPA_PORT) || 9876,
    // The dev orchestrator (scripts/devStartupSequence.mts) pre-resolves a free
    // port and injects it via env; never silently drift to another port, since
    // downstream consumers locate this server through that env contract.
    strictPort: true,
    // Follow static imports from the requested entry so the browser does not
    // wait for each level of the module graph before Vite starts its work.
    preTransformRequests: true,
    proxy: {
      '/api': backendProxy,
      '/oidc': backendProxy,
      '/trpc': backendProxy,
      '/webapi': backendProxy,
      ...(isAdmin && {
        [`^${ADMIN_PAGE_PATTERN}(?:\\?|$)`]: adminDocumentProxy,
        '^/admin(?:/[^?]*)?(?:\\?|$)': adminDocumentProxy,
        '^/(signin|verify-email|reset-password|auth-error)(?:/|\\?|$)': adminDocumentProxy,
      }),
    },
    ...(isAdmin && { fs: { allow: [__dirname] } }),
    watch: createViteWatchOptions([__dirname]),
  },
});
