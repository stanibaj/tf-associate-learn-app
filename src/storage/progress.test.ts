import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyImport, defaultSelection, emptyProgress, importProgress, loadProgress, previewImport, PROGRESS_KEY, resetProgress, saveProgress, type SavedProgress } from './progress';

const sample: SavedProgress = {
  version: 1,
  defaultProvider: 'gcp',
  exercises: {
    'E3.1': { provider: 'docker', token: 'tfx-k7q2x', status: 'passed', stepsPassed: ['plan', 'show'], predictions: { 'predict-plan': { answer: { add: 2, change: 0, destroy: 0 }, correct: true } }, conceptCorrect: 3, passedAt: '2026-12-21T12:00:00.000Z' },
  },
};

afterEach(() => vi.restoreAllMocks());

describe('progress storage', () => {
  it('starts fresh when nothing is stored', () => {
    expect(loadProgress()).toEqual(emptyProgress());
  });
  it('round-trips through localStorage under one versioned key', () => {
    saveProgress(sample);
    expect(Object.keys(localStorage)).toEqual([PROGRESS_KEY]);
    expect(loadProgress()).toEqual(sample);
  });
  it('starts fresh on corrupt JSON', () => {
    localStorage.setItem(PROGRESS_KEY, '{nope');
    expect(loadProgress()).toEqual(emptyProgress());
  });
  it('starts fresh on an unknown version', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...sample, version: 2 }));
    expect(loadProgress()).toEqual(emptyProgress());
  });
  it('does not throw when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded'); });
    expect(loadProgress()).toEqual(emptyProgress());
    expect(saveProgress(sample)).toBe(false);
  });
  it('resets', () => {
    saveProgress(sample);
    resetProgress();
    expect(loadProgress()).toEqual(emptyProgress());
  });
});

describe('importProgress', () => {
  it('accepts an exported file', () => {
    expect(importProgress(JSON.stringify(sample))).toEqual({ ok: true, progress: sample });
  });
  it('rejects anything else with a reason', () => {
    for (const bad of ['not json', '[]', JSON.stringify({ version: 1 }), JSON.stringify({ ...sample, defaultProvider: 'aws' })]) {
      const r = importProgress(bad);
      expect(r.ok).toBe(false);
    }
  });
  it('drops entries that are not well formed instead of failing the whole import', () => {
    const withJunk = { ...sample, exercises: { ...sample.exercises, 'E9.9': { provider: 'docker', token: 'bad' } } };
    const r = importProgress(JSON.stringify(withJunk));
    expect(r.ok && Object.keys(r.progress.exercises)).toEqual(['E3.1']);
  });
});

describe('merging an import', () => {
  const entry = (status: 'passed' | 'in-progress', steps: number, token: string): SavedProgress['exercises'][string] => ({
    provider: 'docker', token, status, stepsPassed: Array.from({ length: steps }, (_, i) => `s${i}`), predictions: {}, conceptCorrect: 0,
  });
  const here: SavedProgress = {
    version: 1, defaultProvider: 'docker',
    exercises: { 'E2.1': entry('in-progress', 1, 'tfx-aaaa1'), 'E3.1': entry('passed', 3, 'tfx-aaaa2'), 'E4.1': entry('in-progress', 2, 'tfx-aaaa3'), 'E4.2': entry('in-progress', 1, 'tfx-aaaa4') },
  };
  const file: SavedProgress = {
    version: 1, defaultProvider: 'gcp',
    exercises: { 'E1.1': entry('passed', 0, 'tfx-bbbb0'), 'E2.1': entry('passed', 5, 'tfx-bbbb1'), 'E3.1': entry('in-progress', 9, 'tfx-bbbb2'), 'E4.1': entry('in-progress', 2, 'tfx-bbbb3'), 'E4.2': entry('in-progress', 2, 'tfx-bbbb4') },
  };

  const run = (mode: 'merge' | 'replace', selected = defaultSelection(previewImport(here, file), mode)) => {
    const p = applyImport(here, file, mode, selected);
    return { provider: p.defaultProvider, tokens: Object.fromEntries(Object.entries(p.exercises).map(([k, v]) => [k, v.token])) };
  };

  it('merging adds what is missing or further along and never undoes a passed exercise', () => {
    expect(run('merge')).toEqual({ provider: 'docker', tokens: { 'E1.1': 'tfx-bbbb0', 'E2.1': 'tfx-bbbb1', 'E3.1': 'tfx-aaaa2', 'E4.1': 'tfx-aaaa3', 'E4.2': 'tfx-bbbb4' } });
  });
  it('replacing takes the whole file and drops what it does not have', () => {
    expect(applyImport(here, file, 'replace', defaultSelection(previewImport(here, file), 'replace'))).toEqual(file);
    const p = applyImport(here, { ...file, exercises: {} }, 'replace', []);
    expect(p.exercises).toEqual({});
  });
  it('takes only the selected exercises and leaves the others as they are here', () => {
    expect(run('merge', ['E1.1']).tokens).toEqual({ 'E1.1': 'tfx-bbbb0', 'E2.1': 'tfx-aaaa1', 'E3.1': 'tfx-aaaa2', 'E4.1': 'tfx-aaaa3', 'E4.2': 'tfx-aaaa4' });
    expect(run('replace', ['E1.1', 'E2.1']).tokens['E3.1']).toBe('tfx-aaaa2');
    expect(run('merge', []).tokens).not.toHaveProperty('E1.1');
  });
});
