import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addOldAttempt, forgetOldAttempts, oldAttempts, subscribeOldAttempts, VM_CLEANUP_KEY } from './vmCleanup';

const a = { exerciseId: 'E3.1', token: 'tfx-aaaaa' };
const b = { exerciseId: 'E4.1', token: 'tfx-bbbbb' };
/** As another tab saves it. */
const otherTab = (list: object[]) => localStorage.setItem(VM_CLEANUP_KEY, JSON.stringify(list));

describe('issue 23: the clean-up list is shared between tabs', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('shows what another tab added, and keeps it on the next change', () => {
    expect(oldAttempts()).toEqual([]);
    otherTab([b]);
    expect(oldAttempts()).toEqual([b]);
    addOldAttempt(a);
    expect(oldAttempts()).toEqual([b, a]);
    forgetOldAttempts([a.token]);
    expect(JSON.parse(localStorage.getItem(VM_CLEANUP_KEY) ?? '')).toEqual([b]);
  });

  it('tells subscribers of another tab’s change', () => {
    const listener = vi.fn();
    const stop = subscribeOldAttempts(listener);
    window.dispatchEvent(new StorageEvent('storage', { key: VM_CLEANUP_KEY }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }));
    stop();
    window.dispatchEvent(new StorageEvent('storage', { key: VM_CLEANUP_KEY }));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('works in memory when storage can’t be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    addOldAttempt(a);
    expect(oldAttempts()).toEqual([a]);
  });
});
