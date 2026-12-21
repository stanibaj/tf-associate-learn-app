import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, importProgress, loadProgress, PROGRESS_KEY, resetProgress, saveProgress, type SavedProgress } from './progress';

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
