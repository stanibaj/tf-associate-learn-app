import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildArchives } from '../scripts/starter-archives';
import { EXERCISES } from '../src/content';
import { applyToken, newToken } from '../src/engine';

const archives = buildArchives(EXERCISES);

describe('starter archives', () => {
  let dir = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'starter-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('tokens are as long as {{token}}, so filling one in keeps the tar valid', () => {
    expect(newToken()).toHaveLength('{{token}}'.length);
  });

  for (const ex of EXERCISES) {
    for (const [provider, variant] of Object.entries(ex.variants)) {
      const files = variant?.starterFiles ?? [];
      if (!files.length) continue;
      it(`${ex.id} ${provider}: tar unpacks to the starter files with the token filled in`, () => {
        const name = `${ex.id}-${provider}.tar`;
        // docker/nginx.conf only serves names of this form.
        expect(name).toMatch(/^E[0-9]+\.[0-9]+-[a-z]+\.tar$/);
        const token = newToken();
        const tar = Buffer.from(archives.get(name) ?? []).toString('latin1').replaceAll('{{token}}', token);
        execFileSync('tar', ['-xf', '-', '-C', dir], { input: Buffer.from(tar, 'latin1') });
        expect(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())).toHaveLength(files.length);
        for (const f of files) {
          expect(f.path).not.toContain('{{token}}');
          expect(readFileSync(join(dir, f.path), 'utf8'), f.path).toBe(applyToken(f.content, token));
        }
      });
    }
  }
});
