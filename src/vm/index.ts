/** The browser VM for the rest of the app (types.ts). Importing this downloads nothing: see machine.ts. */
import { createVm } from './controller';
import { createFakeHost, type FakeVmOptions } from './fake';
import { browserHost } from './machine';
import type { PracticeVm } from './types';

export { MEMORY_MIB } from './machine';
export { VmError } from './types';
export type { PracticeVm, RunOptions, RunResult, Shell, ShellOptions, VmFailure, VmState } from './types';

let vm: PracticeVm | undefined;

declare global {
  interface Window {
    /** Turns on the fake VM, in a test build only (VITE_VM_FAKE, playwright.config.ts). */
    __vmFake?: FakeVmOptions;
  }
}

function host() {
  // A production build replaces the variable with undefined and drops the fake.
  if (import.meta.env.VITE_VM_FAKE && window.__vmFake) {
    // The real download size, so tests see the one request made before Start.
    return { ...createFakeHost(window.__vmFake), downloadSize: browserHost().downloadSize };
  }
  return browserHost();
}

/** One per tab, outside React: it keeps running when a component unmounts. */
export function getPracticeVm(): PracticeVm {
  return (vm ??= createVm(host()));
}
