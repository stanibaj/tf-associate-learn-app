import { describe, expect, it } from 'vitest';
import type { Step } from '../content';
import { exerciseComplete, visibleStepCount } from './flow';

const steps: Step[] = [
  { kind: 'instruction', body: 'a' },
  { kind: 'predict', id: 'p1', question: { kind: 'truefalse', prompt: 'q', answer: true, explain: 'e' } },
  { kind: 'paste', id: 's1', label: 'l', command: 'terraform state list', format: 'text', checks: [{ kind: 'tokenPresent' }] },
  { kind: 'compare', predictId: 'p1', pasteId: 's1', explain: 'x' },
  { kind: 'instruction', body: 'b' },
  { kind: 'paste', id: 's2', label: 'l', command: 'terraform state list', format: 'text', checks: [{ kind: 'tokenPresent' }] },
];

describe('visibleStepCount', () => {
  it('shows up to and including the first unanswered predict step, hiding later steps', () => {
    expect(visibleStepCount(steps, { predicted: [], passed: [] })).toBe(2);
  });
  it('shows up to and including the first paste step whose checks have not passed', () => {
    expect(visibleStepCount(steps, { predicted: ['p1'], passed: [] })).toBe(3);
  });
  it('unlocks compare and later steps once the paste passed', () => {
    expect(visibleStepCount(steps, { predicted: ['p1'], passed: ['s1'] })).toBe(6);
  });
  it('shows everything when every gate is done', () => {
    expect(visibleStepCount(steps, { predicted: ['p1'], passed: ['s1', 's2'] })).toBe(6);
  });
});

describe('exerciseComplete', () => {
  it('needs every predict answered and every paste passed', () => {
    expect(exerciseComplete(steps, { predicted: ['p1'], passed: ['s1'] })).toBe(false);
    expect(exerciseComplete(steps, { predicted: ['p1'], passed: ['s1', 's2'] })).toBe(true);
  });
  it('is true for concept-only exercises with no steps', () => {
    expect(exerciseComplete([], { predicted: [], passed: [] })).toBe(true);
  });
});
