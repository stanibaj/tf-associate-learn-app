import { normalize } from './text';
import type { PlanCounts } from './types';

const PLAN_RE = /Plan: (?:(\d+) to import, )?(\d+) to add, (\d+) to change, (\d+) to destroy(?:, (\d+) to forget)?\./;
const APPLY_RE = /(?:Apply|Destroy) complete! Resources: (?:(\d+) imported, )?(?:(\d+) added, (\d+) changed, )?(\d+) destroyed(?:, (\d+) forgotten)?\./;
// Terraform 1.12 does not print "N to forget" in the summary; it marks each object instead.
const FORGET_MARKER_RE = /^\s*# \S+ will no longer be managed by Terraform, but will not be destroyed/gm;

/**
 * Parse the summary line of `plan`, `apply` or `destroy` output.
 * `No changes.` is all zeros. Returns null when no summary is present.
 */
export function parsePlanSummary(raw: string): PlanCounts | null {
  const text = normalize(raw);
  const n = (s: string | undefined) => (s === undefined ? 0 : Number(s));
  const markers = (text.match(FORGET_MARKER_RE) ?? []).length;

  // An apply or destroy paste also contains its plan; the result line wins.
  const apply = APPLY_RE.exec(text);
  if (apply) {
    return { import: n(apply[1]), add: n(apply[2]), change: n(apply[3]), destroy: n(apply[4]), forget: n(apply[5]) };
  }
  const plan = PLAN_RE.exec(text);
  if (plan) {
    return { import: n(plan[1]), add: n(plan[2]), change: n(plan[3]), destroy: n(plan[4]), forget: plan[5] !== undefined ? n(plan[5]) : markers };
  }
  if (/^No changes\./m.test(text)) return { import: 0, add: 0, change: 0, destroy: 0, forget: markers };
  return null;
}

export function formatCounts(c: PlanCounts): string {
  const parts = [`${c.add} to add`, `${c.change} to change`, `${c.destroy} to destroy`];
  if (c.import) parts.unshift(`${c.import} to import`);
  if (c.forget) parts.push(`${c.forget} to forget`);
  return parts.join(', ');
}
