import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Dump the catalogue (with starter file contents) to e2e/.generated/catalogue.json. */
export default function globalSetup() {
  const root = join(import.meta.dirname, '..');
  const out = join(root, 'e2e', '.generated');
  mkdirSync(out, { recursive: true });
  execFileSync('npx', ['vite', 'build', '--ssr', 'scripts/dump-catalogue.ts', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' });
  const json = execFileSync('node', [join(out, 'dump-catalogue.js')], { cwd: root, encoding: 'utf8' });
  writeFileSync(join(out, 'catalogue.json'), json);
}
