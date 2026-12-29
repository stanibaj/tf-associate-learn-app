import { vmMarkCommand, vmPrepareScript, vmWriteCommand } from '../lib/shell';
import type { PracticeVm, RunResult, VmState } from './types';

export interface Starter {
  exerciseId: string;
  token: string;
  files: { path: string; content: string }[];
}

/** Puts the starter files in the VM's exercise folder, unless it already is this attempt's. */
export async function writeStarter(vm: PracticeVm, { exerciseId, token, files }: Starter): Promise<void> {
  const run = async (command: string, input?: string): Promise<RunResult> => {
    const result = await vm.run(command, input === undefined ? {} : { input });
    if (result.exitCode !== 0) throw new Error(`The starter files could not be written: ${result.stderr.trim() || `exit ${result.exitCode}`}`);
    return result;
  };
  // Every command is built first, so an unsafe value stops it before the folder is touched.
  const writes = files.map((f) => ({ command: vmWriteCommand(exerciseId, f.path), content: f.content }));
  const mark = vmMarkCommand(exerciseId, token);
  if ((await run(vmPrepareScript(exerciseId, token))).stdout.trim() === 'keep') return;
  for (const { command, content } of writes) await run(command, content);
  await run(mark);
}

/** By boot (each has its own ready state), so a write stuck in a broken VM doesn't hold up the next one. */
const queues = new WeakMap<VmState, Promise<void>>();

/** writeStarter, one at a time: a second one must not move a half-written folder. */
export function queueStarter(vm: PracticeVm, starter: Starter): Promise<void> {
  const boot = vm.getState();
  const next = (queues.get(boot) ?? Promise.resolve()).catch(() => {}).then(() => writeStarter(vm, starter));
  queues.set(boot, next);
  return next;
}
