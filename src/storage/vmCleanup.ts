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

function load(): OldAttempt[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(VM_CLEANUP_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return (saved as Partial<OldAttempt>[]).filter((a): a is OldAttempt => typeof a?.exerciseId === 'string' && typeof a.token === 'string' && isValidToken(a.token));
  } catch {
    return [];
  }
}

let list: OldAttempt[] | undefined;
const listeners = new Set<() => void>();

export const oldAttempts = (): OldAttempt[] => (list ??= load());

function set(next: OldAttempt[]): void {
  list = next;
  try {
    localStorage.setItem(VM_CLEANUP_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: the list lasts until the page is left.
  }
  for (const listener of listeners) listener();
}

export function subscribeOldAttempts(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const addOldAttempt = (attempt: OldAttempt): void => set([...oldAttempts(), attempt]);
export const forgetOldAttempts = (tokens: string[]): void => set(oldAttempts().filter((a) => !tokens.includes(a.token)));
export const forgetAllOldAttempts = (): void => set([]);
