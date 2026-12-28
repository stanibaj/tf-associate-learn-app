import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CSP } from '../vite.config';

const root = join(__dirname, '..');
const headers = readFileSync(join(root, 'docker/security-headers.conf'), 'utf8');

describe('docker/security-headers.conf', () => {
  it('sends the same CSP as the page meta tag, plus frame-ancestors', () => {
    const m = headers.match(/add_header Content-Security-Policy "([^"]+)" always;/);
    expect(m?.[1]).toBe(`${CSP}; frame-ancestors 'none'`);
  });

  it('allows scripts and connections only from the app itself and our Umami', () => {
    const directives = CSP.split('; ');
    expect(directives).toContain("script-src 'self' 'wasm-unsafe-eval' https://stats.stab.cloud");
    expect(directives).toContain("connect-src 'self' https://stats.stab.cloud");
    expect(directives).toContain("worker-src 'self' blob:");
  });

  it('lets the browser VM compile WebAssembly, but never evaluate scripts', () => {
    expect(CSP).not.toContain("'unsafe-eval'");
    expect(CSP).not.toContain("'unsafe-inline'");
  });

  it('is included in every location of docker/nginx.conf', () => {
    const conf = readFileSync(join(root, 'docker/nginx.conf'), 'utf8');
    const locations = conf.match(/location [^{]+\{/g) ?? [];
    const includes = conf.match(/include \/etc\/nginx\/snippets\/security-headers\.conf;/g) ?? [];
    expect(locations.length).toBeGreaterThan(0);
    expect(includes.length).toBe(locations.length);
  });
});
