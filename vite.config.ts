/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { starterArchives } from './scripts/starter-archives.ts';

/**
 * The page only loads its own files and our Umami's tracker, and connects
 * only to that Umami (src/lib/analytics.ts). The same policy is sent as a
 * header by nginx (docker/nginx.conf); the meta tag covers
 * any host that can't set headers. Build only: the dev server needs inline scripts.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' https://stats.stab.cloud",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  'connect-src https://stats.stab.cloud',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspMeta(): Plugin {
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

// The app is served from the root of tf-associate.stab.cloud, so base stays '/'.
export default defineConfig({
  base: '/',
  plugins: [react(), cspMeta(), starterArchives()],
  build: {
    target: 'es2022',
    // No inline scripts or styles: the CSP allows only 'self'.
    assetsInlineLimit: 0,
  },
  server: { port: 5173, strictPort: true },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
  },
});
