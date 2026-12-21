import { EXERCISES, OBJECTIVES, type Exercise, type Objective } from '../content';
import type { SavedProgress } from '../storage/progress';
import { exerciseStatus, type Status } from './status';

export interface OutlineItem {
  id: string;
  title: string;
  status: Status;
  current: boolean;
}

export interface Outline {
  groups: { objective: Objective; name: string; items: OutlineItem[] }[];
  next: Exercise | undefined;
  passed: number;
  total: number;
}

/** The whole practice course as seen from one exercise: what is covered, where you are, what comes next. */
export function courseOutline(progress: SavedProgress, currentId: string): Outline {
  const objectives = [...new Set(EXERCISES.map((e) => e.objective))];
  const groups = objectives.map((o) => ({
    objective: o,
    name: OBJECTIVES[o],
    items: EXERCISES.filter((e) => e.objective === o).map((e) => ({ id: e.id, title: e.title, status: exerciseStatus(progress, e.id), current: e.id === currentId })),
  }));
  const index = EXERCISES.findIndex((e) => e.id === currentId);
  return {
    groups,
    next: index >= 0 ? EXERCISES[index + 1] : undefined,
    passed: EXERCISES.filter((e) => exerciseStatus(progress, e.id) === 'passed').length,
    total: EXERCISES.length,
  };
}
