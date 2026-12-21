#!/usr/bin/env node
// Checks every documentation link in src/content/docs.ts still resolves (HTTP 200
// after redirects). Needs the network, so it is not part of `npm test`.
// Usage: node scripts/check-doc-links.mjs
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/content/docs.ts', import.meta.url), 'utf8');
const consts = Object.fromEntries([...src.matchAll(/const (\w+) = '([^']+)'/g)].map((m) => [m[1], m[2]]));
const urls = [...src.matchAll(/url: `([^`]+)`|url: ([A-Z_]+)\b/g)].map((m) => (m[1] ?? '${' + m[2] + '}').replace(/\$\{(\w+)\}/g, (_, k) => consts[k]));
let failed = 0;
for (const url of new Set(urls)) {
  const res = await fetch(url, { redirect: 'follow' });
  const ok = res.status === 200;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${res.status} ${url}`);
}
process.exit(failed ? 1 : 0);
