import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES, type Question, type Step } from '../src/content';
import { defaultHint } from '../src/engine';

/** Documentation links may only point at official docs. */
const DOC_HOSTS = ['registry.terraform.io', 'developer.hashicorp.com', 'cloud.google.com', 'docs.docker.com'];

describe('catalogue schema', () => {
  it('has unique exercise IDs in the form E<objective>.<n>', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of EXERCISES) expect(e.id).toMatch(new RegExp(`^E${e.objective}\\.\\d+$`));
  });

  it('each objective 2 to 8 has at least one hands-on exercise', () => {
    for (let objective = 2; objective <= 8; objective++) {
      const handsOn = EXERCISES.filter((e) => e.objective === objective && Object.keys(e.variants).length > 0);
      expect(handsOn.map((e) => e.id), `objective ${objective}`).not.toEqual([]);
    }
  });

  it('matches the catalogue in docs/spec.md: every exercise, with its Docker and GCP variants', () => {
    const rows = readFileSync(join(import.meta.dirname, '..', 'docs', 'spec.md'), 'utf8')
      .split('\n')
      .filter((l) => /^\| E\d\.\d \|/.test(l))
      .map((l) => l.split('|').map((c) => c.trim()));
    expect(rows.length).toBe(22);
    for (const [, id, objective, , docker, gcp] of rows) {
      const ex = EXERCISES.find((e) => e.id === id);
      expect(ex, id).toBeDefined();
      expect(String(ex?.objective), id).toBe(objective);
      expect(Boolean(ex?.variants.docker), `${id} docker`).toBe(docker === 'Yes');
      expect(Boolean(ex?.variants.gcp), `${id} gcp`).toBe(gcp === 'Yes');
    }
    expect(EXERCISES.length).toBe(rows.length);
  });

  it('issue 24: E2.1, E6.4, E8.1 and GCP variants are not marked as supported in the browser VM', () => {
    for (const ex of EXERCISES) {
      expect(ex.variants.gcp?.vm, `${ex.id} gcp`).toBeUndefined();
      if (['E2.1', 'E6.4', 'E8.1'].includes(ex.id)) {
        expect(ex.variants.docker?.vm, ex.id).toBeUndefined();
        expect(ex.variants.docker?.noVm, `${ex.id} says why`).toBeTruthy();
      }
    }
  });

  for (const ex of EXERCISES) {
    describe(ex.id, () => {
      const check = (q: Question) => {
        if (q.kind === 'single') {
          expect(q.answer).toBeGreaterThanOrEqual(0);
          expect(q.answer).toBeLessThan(q.options.length);
        }
        if (q.kind === 'multi') {
          expect(q.answers.length).toBeGreaterThan(0);
          for (const a of q.answers) expect(a).toBeLessThan(q.options.length);
        }
        expect(q.explain.length).toBeGreaterThan(10);
      };

      it('has valid concept questions and a reachable pass rule', () => {
        ex.conceptQuestions.forEach(check);
        expect(ex.passRule.minConceptCorrect).toBeLessThanOrEqual(ex.conceptQuestions.length);
      });

      for (const [provider, variant] of Object.entries(ex.variants)) {
        if (!variant) continue;
        it(`${provider}: step ids are unique and compare steps point at earlier predict and paste steps`, () => {
          const seen = new Map<string, Step['kind']>();
          for (const step of variant.steps) {
            if (step.kind === 'predict' || step.kind === 'paste') {
              expect(seen.has(step.id), `duplicate step id ${step.id}`).toBe(false);
              seen.set(step.id, step.kind);
            }
            if (step.kind === 'predict') check(step.question);
            if (step.kind === 'compare') {
              expect(seen.get(step.predictId), `compare predictId ${step.predictId}`).toBe('predict');
              expect(seen.get(step.pasteId), `compare pasteId ${step.pasteId}`).toBe('paste');
            }
            if (step.kind === 'paste') {
              expect(step.checks.length).toBeGreaterThan(0);
              for (const c of step.checks) expect(c.hint ?? defaultHint(c), `${step.id}: ${c.kind} needs a hint`).toBeTruthy();
              expect(step.command).not.toMatch(/&&/);
              if (step.format === 'text' && /terraform (plan|apply|destroy)/.test(step.command)) expect(step.command).toContain('-no-color');
            }
          }
        });
        it(`${provider}: has reference docs; every link is https on a docs host, provider links pinned to a version`, () => {
          expect(variant.docs.length).toBeGreaterThan(0);
          const links = [...variant.docs, ...variant.steps.flatMap((st) => (st.kind === 'instruction' ? (st.docs ?? []) : []))];
          for (const d of links) {
            const u = new URL(d.url);
            expect(u.protocol).toBe('https:');
            expect(DOC_HOSTS, d.url).toContain(u.hostname);
            expect(d.label.trim().length).toBeGreaterThan(0);
            if (u.hostname === 'registry.terraform.io' && u.pathname.startsWith('/providers/')) expect(u.pathname, d.url).toMatch(/^\/providers\/[^/]+\/[^/]+\/\d+\.\d+\.\d+\/docs/);
          }
        });
        it(`${provider}: starter configs pin required_version ~> 1.12 and cleanup ends with destroy`, () => {
          const tf = (variant.starterFiles ?? []).filter((f) => f.path === 'terraform.tf');
          if (variant.starterFiles?.length) expect(tf.length).toBe(1);
          for (const f of tf) expect(f.content).toMatch(/required_version\s*=\s*"~> 1\.12"/);
          expect(variant.cleanup).toMatch(/terraform destroy/);
        });
      }
    });
  }
});
