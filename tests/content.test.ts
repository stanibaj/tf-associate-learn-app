/**
 * Content test: every exercise's passing fixtures pass all of its checks, and
 * every failing fixture fails at least one. Catches content broken by a
 * Terraform or provider upgrade: re-record the fixtures and run this.
 *
 * Fixture layout: fixtures/<id>/<provider>/<pasteId>.pass.<json|txt> and
 * <pasteId>.fail-<reason>.<json|txt>, plus <pasteId>.pass-<variant>.<json|txt> for
 * other correct answers; meta.json holds the recording token.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allChecksPass, runChecks } from '../src/engine';
import { EXERCISES, type Provider, type Step } from '../src/content';

const FIX = join(__dirname, '..', 'fixtures');
type PasteStep = Extract<Step, { kind: 'paste' }>;

for (const ex of EXERCISES) {
  for (const [provider, variant] of Object.entries(ex.variants) as [Provider, NonNullable<(typeof ex.variants)[Provider]>][]) {
    describe(`${ex.id} ${provider}`, () => {
      const dir = join(FIX, ex.id, provider);
      const pastes = variant.steps.filter((s): s is PasteStep => s.kind === 'paste');

      it('has a fixture folder with the recording token', () => {
        expect(existsSync(join(dir, 'meta.json')), `${dir}/meta.json`).toBe(true);
      });
      if (!existsSync(join(dir, 'meta.json'))) return;
      const { token } = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { token: string };
      const files = readdirSync(dir);

      for (const step of pastes) {
        const ext = step.format === 'json' ? 'json' : 'txt';
        it(`paste "${step.id}": the passing fixture passes every check`, () => {
          const file = `${step.id}.pass.${ext}`;
          expect(files, `missing fixtures/${ex.id}/${provider}/${file}`).toContain(file);
          const results = runChecks(readFileSync(join(dir, file), 'utf8'), step.checks, { token, format: step.format });
          const bad = results.filter((r) => r.status === 'fail' || r.status === 'error');
          expect(bad.map((r) => `${r.check.kind}: ${r.message}`)).toEqual([]);
          expect(allChecksPass(results)).toBe(true);
        });
        for (const pass of files.filter((f) => f.startsWith(`${step.id}.pass-`))) {
          it(`paste "${step.id}": ${pass}, another correct answer, passes every check`, () => {
            const results = runChecks(readFileSync(join(dir, pass), 'utf8'), step.checks, { token, format: step.format });
            expect(results.filter((r) => r.status !== 'pass').map((r) => r.message)).toEqual([]);
          });
        }
        for (const fail of files.filter((f) => f.startsWith(`${step.id}.fail-`))) {
          it(`paste "${step.id}": ${fail} fails at least one check`, () => {
            const results = runChecks(readFileSync(join(dir, fail), 'utf8'), step.checks, { token, format: step.format });
            expect(allChecksPass(results)).toBe(false);
          });
        }
      }

      it('has at least one realistic failing fixture', () => {
        expect(files.some((f) => /\.fail-/.test(f))).toBe(true);
      });

      it('has no pass/fail fixture for a paste step that does not exist', () => {
        const ids = new Set(pastes.map((p) => p.id));
        const orphans = files.filter((f) => /\.(pass|pass-[^.]+|fail-[^.]+)\.(json|txt)$/.test(f)).filter((f) => !ids.has(f.replace(/\.(pass|pass-[^.]+|fail-[^.]+)\.(json|txt)$/, '')));
        expect(orphans).toEqual([]);
      });
    });
  }
}

// Issue #34: the learner ran a console command without knowing what it does.
describe('issue 34: the E4.6 console command on the data source is explained before it is run', () => {
  const variants = EXERCISES.find((e) => e.id === 'E4.6')?.variants;
  it.each([
    ['docker', 'data.docker_network.shared.driver', 'upper('],
    ['gcp', 'data.google_compute_network.shared.name', 'replace('],
  ] as const)('%s', (provider, reference, fn) => {
    const steps = variants?.[provider]?.steps ?? [];
    const before = steps[steps.findIndex((s) => s.kind === 'paste' && s.id === 'console-data') - 1];
    const body = before?.kind === 'instruction' ? before.body : '';
    for (const part of [reference, fn, 'echo', 'pipe']) expect(body).toContain(part);
  });
});
