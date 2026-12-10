import { copyFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { excludeDraftNotes } from './scripts/build/exclude-draft-notes.js';
import { seoFiles } from './scripts/build/seo-files.js';
import { transactionReferenceFiles } from './scripts/build/transaction-reference-files.js';

const OUTPUT_DIRECTORY = process.env.XCR_OUT_DIR ?? 'dist';
const SERVED_FROM_ROOT = process.env.XCR_BASE_PATH === undefined;
const ANALYTICS_ENABLED = SERVED_FROM_ROOT;
const ANALYTICS_SCRIPT =
  /\s*<script\b[^>]*\bsrc="https:\/\/static\.cloudflareinsights\.com\/[^"]*"[^>]*><\/script>/g;

function analyticsBeacon() {
  return {
    name: 'xcr-analytics-beacon',
    transformIndexHtml: (html) => (ANALYTICS_ENABLED ? html : html.replace(ANALYTICS_SCRIPT, '')),
  };
}

function staticHostingFiles() {
  let outputDirectory = OUTPUT_DIRECTORY;
  return {
    name: 'xcr-static-hosting-files',
    apply: 'build',
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      copyFileSync(join(outputDirectory, 'index.html'), join(outputDirectory, '404.html'));
      writeFileSync(join(outputDirectory, '.nojekyll'), '');
    },
  };
}

export default defineConfig({
  base: process.env.XCR_BASE_PATH ?? '/',
  plugins: [
    excludeDraftNotes(),
    react(),
    analyticsBeacon(),
    staticHostingFiles(),
    transactionReferenceFiles(),
    seoFiles({ enabled: SERVED_FROM_ROOT }),
  ],
  optimizeDeps: {
    entries: ['index.html', 'src/**/*.{js,jsx}', '!src/**/*.test.{js,jsx}'],
  },
  build: {
    outDir: OUTPUT_DIRECTORY,
    sourcemap: false,
    assetsInlineLimit: (filePath) => (filePath.endsWith('.svg') ? false : undefined),
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'vendor', test: /[\\/]node_modules[\\/]/ },
          ],
        },
      },
    },
  },
});
