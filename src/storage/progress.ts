/**
 * Progress lives in localStorage under one versioned key. Pasted output is
 * never stored: it can hold real values from state, including secrets.
 */
export type ProviderId = 'docker' | 'gcp';

export interface ExerciseProgress {
  provider: ProviderId;
  token: string;
  status: 'in-progress' | 'passed';
  stepsPassed: string[];
  predictions: Record<string, { answer: unknown; correct: boolean }>;
  conceptCorrect: number;
  passedAt?: string;
}

export interface SavedProgress {
  version: 1;
  defaultProvider: ProviderId;
  exercises: Record<string, ExerciseProgress>;
}

export const PROGRESS_KEY = 'tf-associate:progress:v1';

export function emptyProgress(): SavedProgress {
  return { version: 1, defaultProvider: 'docker', exercises: {} };
}

const isProvider = (v: unknown): v is ProviderId => v === 'docker' || v === 'gcp';
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

function validEntry(v: unknown): v is ExerciseProgress {
  if (!isObject(v)) return false;
  return (
    isProvider(v.provider) &&
    typeof v.token === 'string' && /^tfx-[a-z0-9]{5}$/.test(v.token) &&
    (v.status === 'in-progress' || v.status === 'passed') &&
    Array.isArray(v.stepsPassed) && v.stepsPassed.every((s) => typeof s === 'string') &&
    isObject(v.predictions) && Object.values(v.predictions).every((p) => isObject(p) && typeof p.correct === 'boolean') &&
    typeof v.conceptCorrect === 'number' &&
    (v.passedAt === undefined || typeof v.passedAt === 'string')
  );
}

type Parsed = { ok: true; progress: SavedProgress } | { ok: false; reason: string };

function parse(text: string): Parsed {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'The file is not valid JSON.' };
  }
  if (!isObject(data)) return { ok: false, reason: 'The file is not a progress export.' };
  if (data.version !== 1) return { ok: false, reason: 'The file is from an unknown version of this app.' };
  if (!isProvider(data.defaultProvider) || !isObject(data.exercises)) return { ok: false, reason: 'The file is not a progress export.' };
  const exercises: Record<string, ExerciseProgress> = {};
  for (const [id, entry] of Object.entries(data.exercises)) if (validEntry(entry)) exercises[id] = entry;
  return { ok: true, progress: { version: 1, defaultProvider: data.defaultProvider, exercises } };
}

export function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return emptyProgress();
    const r = parse(raw);
    return r.ok ? r.progress : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

/** Returns false when storage is unavailable; the app keeps working in memory. */
export function saveProgress(progress: SavedProgress): boolean {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function resetProgress(): void {
  try {
    localStorage.removeItem(PROGRESS_KEY);
  } catch {
    // Storage unavailable: nothing to reset.
  }
}

export function exportProgress(progress: SavedProgress): string {
  return JSON.stringify(progress, null, 2);
}

export function importProgress(text: string): Parsed {
  return parse(text);
}
