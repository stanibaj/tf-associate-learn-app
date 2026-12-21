import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../content';
import { emptyProgress } from '../storage/progress';
import { courseOutline } from './outline';

describe('courseOutline', () => {
  it('groups exercises by objective, in catalogue order, with status and the current one marked', () => {
    const p = emptyProgress();
    p.exercises['E3.1'] = { provider: 'docker', token: 'tfx-aaaaa', status: 'passed', stepsPassed: [], predictions: {}, conceptCorrect: 3 };
    const o = courseOutline(p, 'E4.1');
    expect(o.groups.map((g) => g.objective)).toEqual([...new Set(EXERCISES.map((e) => e.objective))]);
    const items = o.groups.flatMap((g) => g.items);
    expect(items.find((i) => i.id === 'E3.1')?.status).toBe('passed');
    expect(items.find((i) => i.id === 'E4.1')?.current).toBe(true);
    expect(items.filter((i) => i.current)).toHaveLength(1);
  });
  it('points to the next exercise in order, and to none after the last', () => {
    const i = EXERCISES.findIndex((e) => e.id === 'E3.1');
    expect(courseOutline(emptyProgress(), 'E3.1').next?.id).toBe(EXERCISES[i + 1]?.id);
    const last = EXERCISES[EXERCISES.length - 1]?.id ?? '';
    expect(courseOutline(emptyProgress(), last).next).toBeUndefined();
  });
  it('counts what is covered', () => {
    const p = emptyProgress();
    p.exercises['E6.3'] = { provider: 'docker', token: 'tfx-aaaaa', status: 'passed', stepsPassed: [], predictions: {}, conceptCorrect: 2 };
    expect(courseOutline(p, 'E3.1')).toMatchObject({ passed: 1, total: EXERCISES.length });
  });
});
