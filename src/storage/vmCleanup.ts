/**
 * The attempts given up in browser mode whose containers and networks the
 * learner has not been asked about yet (the VM may not be running). Its own
 * key: not part of progress, export or import.
 */
import { isValidToken } from '../engine/token';

export const VM_CLEANUP_KEY = 'tf-associate:vm-cleanup:v1';

export interface OldAttempt {
  exerciseId: string;
  token: string;
}

function parse(text: string | null): OldAttempt[] {
  try {
    const saved: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(saved)) return [];
    return (saved as Partial<OldAttempt>[]).filter((a): a is OldAttempt => typeof a?.exerciseId === 'string' && typeof a.token === 'string' && isValidToken(a.token));
  } catch {
    return [];
  }
}

// Storage is shared with other tabs, so it is read every time. This tab's copy
// counts only when storage doesn't work.
let memory: string | null = null;
let stored = true;
function read(): string | null {
  if (!stored) return memory;
  try {
    return localStorage.getItem(VM_CLEANUP_KEY);
  } catch {
    return memory;
  }
}

// The same array for the same text, as useSyncExternalStore needs.
let last: { text: string | null; list: OldAttempt[] } = { text: null, list: [] };
export function oldAttempts(): OldAttempt[] {
  const text = read();
  if (text !== last.text) last = { text, list: parse(text) };
  return last.list;
}

const listeners = new Set<() => void>();

function set(next: OldAttempt[]): void {
  memory = JSON.stringify(next);
  try {
    localStorage.setItem(VM_CLEANUP_KEY, memory);
    stored = true;
  } catch {
    // Storage unavailable: the list lasts until the page is left.
    stored = false;
  }
  for (const listener of listeners) listener();
}

/** Told of changes made here and in other tabs. */
export function subscribeOldAttempts(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    // No key: another tab cleared storage.
    if (e.key === VM_CLEANUP_KEY || e.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export const addOldAttempt = (attempt: OldAttempt): void => set([...oldAttempts(), attempt]);
export const forgetOldAttempts = (tokens: string[]): void => set(oldAttempts().filter((a) => !tokens.includes(a.token)));
export const forgetAllOldAttempts = (): void => set([]);
