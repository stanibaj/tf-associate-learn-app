import type { Step } from '../content';

export interface FlowState {
  /** predict step ids that are answered (and therefore locked) */
  predicted: readonly string[];
  /** paste step ids whose checks all passed */
  passed: readonly string[];
}

/**
 * How many steps, from the top, are visible. A predict step hides everything
 * after it until it is answered; a paste step hides everything after it until
 * all its checks pass. Instruction and compare steps never block.
 */
export function visibleStepCount(steps: readonly Step[], state: FlowState): number {
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s?.kind === 'predict' && !state.predicted.includes(s.id)) return i + 1;
    if (s?.kind === 'paste' && !state.passed.includes(s.id)) return i + 1;
  }
  return steps.length;
}

export function exerciseComplete(steps: readonly Step[], state: FlowState): boolean {
  return steps.every((s) => (s.kind === 'predict' ? state.predicted.includes(s.id) : s.kind === 'paste' ? state.passed.includes(s.id) : true));
}
