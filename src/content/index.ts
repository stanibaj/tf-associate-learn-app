import type { Exercise } from './types';
import { E1_1 } from './E1.1';
import { E2_1 } from './E2.1';
import { E2_2 } from './E2.2';
import { E3_1 } from './E3.1';
import { E3_2 } from './E3.2';
import { E4_1 } from './E4.1';
import { E4_2 } from './E4.2';
import { E4_3 } from './E4.3';
import { E4_4 } from './E4.4';
import { E4_5 } from './E4.5';
import { E4_6 } from './E4.6';
import { E5_1 } from './E5.1';
import { E5_2 } from './E5.2';
import { E6_1 } from './E6.1';
import { E6_2 } from './E6.2';
import { E6_3 } from './E6.3';
import { E6_4 } from './E6.4';
import { E7_1 } from './E7.1';
import { E7_2 } from './E7.2';
import { E7_3 } from './E7.3';
import { E8_1 } from './E8.1';
import { E8_2 } from './E8.2';

/** The catalogue, in objective order. */
export const EXERCISES: Exercise[] = [E1_1, E2_1, E2_2, E3_1, E3_2, E4_1, E4_2, E4_3, E4_4, E4_5, E4_6, E5_1, E5_2, E6_1, E6_2, E6_3, E6_4, E7_1, E7_2, E7_3, E8_1, E8_2];

export const EXERCISES_BY_ID: ReadonlyMap<string, Exercise> = new Map(EXERCISES.map((e) => [e.id, e]));

export * from './types';
