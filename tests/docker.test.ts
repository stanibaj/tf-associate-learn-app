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

  it('keeps connect-src none, so pasted output can never be sent anywhere', () => {
    expect(headers).toContain("connect-src 'none'");
  });

  it('is included in every location of docker/nginx.conf', () => {
    const conf = readFileSync(join(root, 'docker/nginx.conf'), 'utf8');
    const locations = conf.match(/location [^{]+\{/g) ?? [];
    const includes = conf.match(/include \/etc\/nginx\/snippets\/security-headers\.conf;/g) ?? [];
    expect(locations.length).toBeGreaterThan(0);
    expect(includes.length).toBe(locations.length);
  });
});
