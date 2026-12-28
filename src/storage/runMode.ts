/** Where the learner runs exercises. Its own key: not part of progress, export or import. */
export type RunMode = 'browser' | 'own';

export const RUN_MODE_KEY = 'tf-associate:run-mode:v1';

export function loadRunMode(): RunMode {
  try {
    return localStorage.getItem(RUN_MODE_KEY) === 'browser' ? 'browser' : 'own';
  } catch {
    return 'own';
  }
}

export function saveRunMode(mode: RunMode): void {
  try {
    localStorage.setItem(RUN_MODE_KEY, mode);
  } catch {
    // Storage unavailable: the choice lasts until the page is left.
  }
}
