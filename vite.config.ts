import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { VitePWA } from "vite-plugin-pwa";
import compression from "vite-plugin-compression";

import { execSync } from "child_process";

const getGitCommit = (): string => {
  if (process.env.VITE_BUILD_COMMIT) return process.env.VITE_BUILD_COMMIT.trim();
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.trim();
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};

const APP_VERSION = process.env.npm_package_version ?? "2.3.0";
const BUILD_TIME = new Date().toISOString();
const BUILD_COMMIT = getGitCommit();

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
    __BUILD_COMMIT__: JSON.stringify(BUILD_COMMIT),
    'import.meta.env.VITE_BUILD_TIME': JSON.stringify(BUILD_TIME),
    'import.meta.env.VITE_BUILD_COMMIT': JSON.stringify(BUILD_COMMIT),
  },
  build: {
    sourcemap: false,
    minify: 'terser',
    chunkSizeWarningLimit: 600,
    target: 'es2015',
    cssCodeSplit: true,
    modulePreload: {
      polyfill: false,
      resolveDependencies: (filename, deps) => {
        // Exclude heavy secondary vendor chunks from modulepreload (they load lazily on route navigation)
        return deps.filter(dep =>
          !dep.includes('pdf-vendor') &&
          !dep.includes('charts') &&
          !dep.includes('radix-ui') &&
          !dep.includes('animations') &&
          !dep.includes('hls') &&
          !dep.includes('html2canvas')
        );
      }
    },
    terserOptions: {
      compress: {
        drop_console: false,
        drop_debugger: mode === 'production',
        pure_funcs: [],
      },
      mangle: {
        safari10: true, // Better Safari 10+ compatibility
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/');
          // Keep shared micro-runtime utilities & Vite preload helper in vendor-core
          // so Rollup never co-locates them inside lazy pdf-vendor or charts chunks.
          if (
            normalizedId.includes('preload-helper') ||
            normalizedId.includes('commonjsHelpers') ||
            normalizedId.includes('/node_modules/clsx/') ||
            normalizedId.includes('/node_modules/tailwind-merge/')
          ) {
            return 'vendor-core';
          }
          // Keep remaining virtual modules and app source in entry/route chunks
          // so heavy lazy libraries never get pulled onto Home.
          if (normalizedId.startsWith('\0') || !normalizedId.includes('/node_modules/')) {
            return undefined;
          }
          if (
            normalizedId.includes('/node_modules/pdfjs-dist/') ||
            normalizedId.includes('/node_modules/jspdf/')
          ) {
            return 'pdf-vendor';
          }
          if (
            normalizedId.includes('/node_modules/recharts/') ||
            normalizedId.includes('/node_modules/recharts-scale/') ||
            normalizedId.includes('/node_modules/victory-vendor/') ||
            normalizedId.includes('/node_modules/d3-')
          ) {
            return 'charts';
          }
          if (normalizedId.includes('/node_modules/hls.js/')) {
            return 'hls';
          }
          if (normalizedId.includes('/node_modules/html2canvas/')) {
            return 'html2canvas';
          }
          if (
            normalizedId.includes('/node_modules/framer-motion/') ||
            normalizedId.includes('/node_modules/motion-dom/') ||
            normalizedId.includes('/node_modules/motion-utils/')
          ) {
            return 'animations';
          }
          if (normalizedId.includes('/node_modules/@radix-ui/')) {
            return 'radix-ui';
          }
          if (normalizedId.includes('/node_modules/@tanstack/react-query/')) {
            return 'react-query';
          }
          if (
            normalizedId.includes('/node_modules/react-router') ||
            normalizedId.includes('/node_modules/@remix-run/router/')
          ) {
            return 'vendor-router';
          }
          if (normalizedId.includes('/node_modules/embla-carousel')) {
            return 'carousel';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: "::",
    port: 8080,
    proxy: {
      "/api": {
        target: "http://localhost:54321/functions/v1",
        changeOrigin: true,
      },
    },
  },
  plugins: [
    {
      name: 'serve-android-assets',
      configureServer(server) {
        server.middlewares.use('/android_asset/mushaf', (req, res, next) => {
          const urlPath = req.url?.split('?')[0] || '';
          const filePath = path.join(__dirname, 'android/app/src/main/assets/mushaf', urlPath);
          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            res.setHeader('Content-Type', 'image/webp');
            res.setHeader('Cache-Control', 'public, max-age=31536000');
            fs.createReadStream(filePath).pipe(res);
          } else {
            next();
          }
        });
      }
    },
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'prompt',
      injectRegister: null,
      manifest: false,
      includeAssets: [
        'favicon.ico',
        'icons/icon-192.png',
        'icons/icon-maskable-192.png',
        'icons/apple-touch-icon.png',
      ],
      devOptions: {
        enabled: false, // Disable SW in dev to prevent caching of Vite internal files
      },
      // Precaching strictly limited to lightweight app shell (<= 3 MB total).
      // Heavy Mushaf images, Hadith .jgz/.json packs, Audio, E-books, and secondary vendor chunks are excluded.
      injectManifest: {
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        globPatterns: [
          'index.html',
          'manifest.webmanifest',
          'favicon.ico',
          'icons/icon-192.png',
          'icons/icon-maskable-192.png',
          'icons/apple-touch-icon.png',
          'assets/index-*.js',
          'assets/vendor-core-*.js',
          'assets/vendor-router-*.js',
          'assets/react-query-*.js',
          'assets/radix-ui-*.js',
          'assets/animations-*.js',
          'assets/SurahList-*.js',
          'assets/QuranReader-*.js',
          'assets/Qibla-*.js',
          'assets/Services-*.js',
          'assets/Profile-*.js',
          'assets/SettingsSubPage-*.js',
          'assets/quran-guide-i18n-*.js',
          'assets/*.css',
        ],
        globIgnores: [
          '**/*.map',
          '**/*.gz',
          '**/*.br',
          '**/data/**',
          '**/mushaf/**',
          '**/audio/**',
          '**/images/**',
          '**/optimized/**',
          '**/screenshots/**',
          '**/pdf-vendor-*.js',
          '**/hls-*.js',
          '**/charts-*.js',
          '**/html2canvas-*.js',
        ],
      },
    }),
    compression({
      algorithm: 'gzip',
      ext: '.gz',
      threshold: 10240, // Only compress files > 10KB
      filter: /\.(js|mjs|css|html)$/i,
    }),
    compression({
      algorithm: 'brotliCompress',
      ext: '.br',
      threshold: 10240,
      filter: /\.(js|mjs|css|html)$/i,
    })
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      'react-i18next',
      'i18next',
      'use-sync-external-store/shim',
    ],
  },
}));
