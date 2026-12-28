import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress, loadProgress, PROGRESS_KEY, saveProgress, type SavedProgress } from '../storage/progress';
import { ProgressProvider, useProgress } from './ProgressContext';

const pass = (id: string) => (p: SavedProgress): SavedProgress => ({
  ...p,
  exercises: { ...p.exercises, [id]: { provider: 'docker', token: 'tfx-abcde', status: 'passed', stepsPassed: [], predictions: {}, conceptCorrect: 0 } },
});
// Each provider is one tab: same storage, separate memory.
const openTab = () => renderHook(() => useProgress(), { wrapper: ({ children }) => <ProgressProvider>{children}</ProgressProvider> }).result;

describe('ProgressProvider with two tabs open', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('keeps what both tabs complete', () => {
    const a = openTab();
    const b = openTab();
    act(() => a.current.update(pass('E1.1')));
    act(() => b.current.update(pass('E3.1')));
    expect(Object.keys(loadProgress().exercises).sort()).toEqual(['E1.1', 'E3.1']);
  });

  it('shows what another tab saved, including a reset', () => {
    const a = openTab();
    saveProgress(pass('E2.1')(emptyProgress()));
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: PROGRESS_KEY })));
    expect(a.current.progress.exercises['E2.1']?.status).toBe('passed');
    saveProgress(emptyProgress());
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: PROGRESS_KEY })));
    expect(a.current.progress.exercises).toEqual({});
  });

  it('keeps working in memory when saving fails', () => {
    saveProgress(emptyProgress());
    const a = openTab();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded'); });
    act(() => a.current.update(pass('E1.1')));
    act(() => a.current.update(pass('E3.1')));
    expect(Object.keys(a.current.progress.exercises)).toEqual(['E1.1', 'E3.1']);
  });
});
