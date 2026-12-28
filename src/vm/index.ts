/** The browser VM for the rest of the app (types.ts). Importing this downloads nothing: see machine.ts. */
import { createVm } from './controller';
import { browserHost } from './machine';
import type { PracticeVm } from './types';

export { VmError } from './types';
export type { PracticeVm, RunOptions, RunResult, Shell, ShellOptions, VmFailure, VmState } from './types';

let vm: PracticeVm | undefined;

/** One per tab, outside React: it keeps running when a component unmounts. */
export function getPracticeVm(): PracticeVm {
  return (vm ??= createVm(browserHost()));
}
