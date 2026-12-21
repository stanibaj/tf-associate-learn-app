/**
 * A check run against one pasted output. String parameters may contain {{token}}.
 * `hint` is shown only when the check fails: where to look, never the solution.
 */
export type Check = CheckBody & { hint?: string };

export type CheckBody =
  | { kind: 'jsonValid' }
  | { kind: 'resourceExists'; address: string }
  | { kind: 'resourceAbsent'; address: string }
  | { kind: 'resourceCount'; type: string; count: number }
  | { kind: 'attrEquals'; address: string; path: string; value: unknown }
  | { kind: 'attrMatches'; address: string; path: string; regex: string }
  | { kind: 'outputEquals'; name: string; value: unknown }
  | { kind: 'outputSensitive'; name: string }
  | { kind: 'planSummary'; add: number; change: number; destroy: number; import?: number; forget?: number }
  /** describe says what is looked for, in words; shown next to the result. */
  | { kind: 'textMatches'; regex: string; flags?: string; describe: string }
  | { kind: 'tokenPresent' }
  | { kind: 'terraformVersion'; min: string };

/** warn only comes from terraformVersion and does not block progress. */
export type CheckStatus = 'pass' | 'fail' | 'error' | 'warn';

export interface CheckResult {
  check: Check;
  status: CheckStatus;
  message: string;
}

export interface CheckContext {
  token: string;
  format: 'json' | 'text';
}

export interface StateResource {
  address: string;
  type: string;
  name: string;
  values: Record<string, unknown>;
}

export interface PlanCounts {
  import: number;
  add: number;
  change: number;
  destroy: number;
  forget: number;
}
