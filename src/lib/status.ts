import type { Exercise, Provider } from '../content';
import type { SavedProgress } from '../storage/progress';

export type Status = 'not-started' | 'in-progress' | 'passed';

export function exerciseStatus(progress: SavedProgress, id: string): Status {
  return progress.exercises[id]?.status ?? 'not-started';
}

/** Terraform's plan symbols as status: + passed, ~ in progress, · not started. */
export const SIGIL: Record<Status, { sigil: string; tone: 'add' | 'change' | 'none'; label: string }> = {
  passed: { sigil: '+', tone: 'add', label: 'Passed' },
  'in-progress': { sigil: '~', tone: 'change', label: 'In progress' },
  'not-started': { sigil: '·', tone: 'none', label: 'Not started' },
};

export function providersOf(ex: Exercise): Provider[] {
  return (['docker', 'gcp'] as const).filter((p) => ex.variants[p]);
}

export const PROVIDER_LABEL: Record<Provider, string> = { docker: 'Docker', gcp: 'GCP' };
