import { getPath } from './path';
import { formatCounts, parsePlanSummary } from './plan';
import { parseStateList, resourcesFromShowJson, typeFromAddress } from './state';
import { normalize } from './text';
import { applyToken } from './token';
import type { Check, CheckContext, CheckResult, CheckStatus, StateResource } from './types';

/** The paste parsed once, shared by every check. */
interface Parsed {
  text: string;
  json: { ok: true; value: unknown } | { ok: false; error: string };
}

function parse(raw: string): Parsed {
  const text = normalize(raw).trim();
  if (!text) return { text, json: { ok: false, error: 'The paste is empty.' } };
  try {
    return { text, json: { ok: true, value: parseJsonLenient(text) } };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    return { text, json: { ok: false, error: `The paste is not valid JSON (${why}). Paste the complete command output, from the first { to the last }.` } };
  }
}

const code = (s: unknown) => `\`${typeof s === 'string' ? s : JSON.stringify(s)}\``;
const list = (items: string[], max = 6) =>
  items.length === 0 ? 'nothing' : items.slice(0, max).map(code).join(', ') + (items.length > max ? `, and ${items.length - max} more` : '');

function result(check: Check, status: CheckStatus, message: string): CheckResult {
  return { check, status, message };
}

/** Addresses from show -json (format json) or state list text (format text). */
function addresses(p: Parsed, ctx: CheckContext): { ok: true; resources: StateResource[] | null; addresses: string[] } | { ok: false; error: string } {
  if (ctx.format === 'json') {
    if (!p.json.ok) return { ok: false, error: p.json.error };
    const resources = resourcesFromShowJson(p.json.value);
    return { ok: true, resources, addresses: resources.map((r) => r.address) };
  }
  return { ok: true, resources: null, addresses: parseStateList(p.text) };
}

/**
 * Parse JSON, tolerating text around it, such as a copied shell prompt line:
 * if the whole paste isn't JSON, try from the first `{` or `[` to the last `}` or `]`.
 * Throws the original error when that fails too.
 */
function parseJsonLenient(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    const start = text.search(/[{[]/);
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    if (start > 0 || (start === 0 && end < text.length - 1)) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        // fall through to the original error
      }
    }
    throw e;
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Fill in {{token}} in a string, or in every string inside a list or map. */
function sub<T>(value: T, token: string): T {
  if (typeof value === 'string') return applyToken(value, token) as T;
  if (Array.isArray(value)) return value.map((v: unknown) => sub(v, token)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sub(v as unknown, token)])) as T;
  }
  return value;
}

function runOne(check: Check, p: Parsed, ctx: CheckContext): CheckResult {
  const t = ctx.token;
  switch (check.kind) {
    case 'jsonValid':
      return p.json.ok ? result(check, 'pass', 'Valid JSON.') : result(check, 'error', p.json.error);

    case 'resourceExists':
    case 'resourceAbsent': {
      const a = addresses(p, ctx);
      if (!a.ok) return result(check, 'error', a.error);
      const address = sub(check.address, t);
      const present = a.addresses.includes(address);
      if (check.kind === 'resourceExists') {
        if (present) return result(check, 'pass', `Found ${code(address)}.`);
        return result(check, 'fail', a.addresses.length === 0 ? `No resource ${code(address)} found. The state is empty.` : `No resource ${code(address)} found. Found: ${list(a.addresses)}.`);
      }
      return present ? result(check, 'fail', `${code(address)} is still in the state.`) : result(check, 'pass', `${code(address)} is not in the state.`);
    }

    case 'resourceCount': {
      const a = addresses(p, ctx);
      if (!a.ok) return result(check, 'error', a.error);
      const ofType = a.resources ? a.resources.filter((r) => r.type === check.type).map((r) => r.address) : a.addresses.filter((x) => typeFromAddress(x) === check.type);
      return ofType.length === check.count
        ? result(check, 'pass', `Found ${ofType.length} ${code(check.type)} resources.`)
        : result(check, 'fail', `Expected ${check.count} ${code(check.type)} resources, found ${ofType.length}${ofType.length ? `: ${list(ofType)}` : ''}.`);
    }

    case 'attrEquals':
    case 'attrMatches': {
      if (!p.json.ok) return result(check, 'error', p.json.error);
      const address = sub(check.address, t);
      const resources = resourcesFromShowJson(p.json.value);
      const res = resources.find((r) => r.address === address);
      if (!res) return result(check, 'fail', `No resource ${code(address)} found. Found: ${list(resources.map((r) => r.address))}.`);
      const got = getPath(res.values, check.path);
      if (!got.found) return result(check, 'fail', `${code(address)} has no attribute ${code(check.path)}.`);
      if (check.kind === 'attrEquals') {
        const want = sub(check.value, t);
        return deepEqual(got.value, want)
          ? result(check, 'pass', `${code(address)} ${check.path} is ${code(got.value)}.`)
          : result(check, 'fail', `${code(address)} ${check.path} is ${code(got.value)}, which doesn't match.`);
      }
      let re: RegExp;
      try {
        re = new RegExp(sub(check.regex, t));
      } catch {
        return result(check, 'error', `Invalid pattern in this exercise: ${check.regex}`);
      }
      if (typeof got.value !== 'string') return result(check, 'fail', `${code(address)} ${check.path} is ${code(got.value)}, not text.`);
      return re.test(got.value)
        ? result(check, 'pass', `${code(address)} ${check.path} is ${code(got.value)}.`)
        : result(check, 'fail', `${code(address)} ${check.path} is ${code(got.value)}, which doesn't match.`);
    }

    case 'outputEquals':
    case 'outputSensitive': {
      if (!p.json.ok) return result(check, 'error', p.json.error);
      const outputs = p.json.value;
      if (outputs === null || typeof outputs !== 'object' || Array.isArray(outputs)) {
        return result(check, 'error', 'Expected the output of `terraform output -json`: an object of output names.');
      }
      const map = outputs as Record<string, { sensitive?: boolean; value?: unknown } | undefined>;
      const out = map[check.name];
      if (!out || typeof out !== 'object') return result(check, 'fail', `No output ${code(check.name)} found. Found: ${list(Object.keys(map))}.`);
      if (check.kind === 'outputSensitive') {
        return out.sensitive === true ? result(check, 'pass', `${code(check.name)} is marked sensitive.`) : result(check, 'fail', `${code(check.name)} is not marked sensitive.`);
      }
      const want = sub(check.value, t);
      return deepEqual(out.value, want)
        ? result(check, 'pass', `Output ${code(check.name)} is ${code(out.value)}.`)
        : result(check, 'fail', `Output ${code(check.name)} is ${code(out.value)}, which doesn't match.`);
    }

    case 'planSummary': {
      const counts = parsePlanSummary(p.text);
      if (!counts) return result(check, 'error', 'No plan summary found. Look for a line starting with "Plan:" or "No changes." and paste the whole output.');
      const want = { import: check.import, add: check.add, change: check.change, destroy: check.destroy, forget: check.forget };
      const ok = (Object.keys(want) as (keyof typeof want)[]).every((k) => want[k] === undefined || want[k] === counts[k]);
      return ok ? result(check, 'pass', `Summary: ${formatCounts(counts)}.`) : result(check, 'fail', `The summary says ${formatCounts(counts)}, which doesn't match.`);
    }

    case 'textMatches': {
      let re: RegExp;
      try {
        re = new RegExp(sub(check.regex, t), check.flags ?? 'm');
      } catch {
        return result(check, 'error', `Invalid pattern in this exercise: ${check.regex}`);
      }
      return re.test(p.text) ? result(check, 'pass', 'Found it.') : result(check, 'fail', `Not found in the paste: ${applyToken(check.describe, t).replace(/^./, (c) => c.toLowerCase())}.`);
    }

    case 'tokenPresent':
      return p.text.includes(t)
        ? result(check, 'pass', `Found your token ${code(t)}.`)
        : result(check, 'fail', `Your token ${code(t)} is not in the paste. Is this output from the current attempt?`);

    case 'terraformVersion': {
      let version: string | undefined;
      if (p.json.ok && p.json.value && typeof p.json.value === 'object') {
        const v = (p.json.value as { terraform_version?: unknown }).terraform_version;
        if (typeof v === 'string') version = v;
      }
      version ??= /Terraform v(\d+\.\d+\.\d+)/.exec(p.text)?.[1];
      if (!version) return result(check, 'warn', 'No Terraform version found in the paste.');
      return compareVersions(version, check.min) >= 0
        ? result(check, 'pass', `Terraform ${version}.`)
        : result(check, 'warn', `Terraform ${version} is older than ${check.min}. Output may differ from what this exercise expects.`);
    }
  }
}

/** Run every check against the paste and return one result per check, in order. */
export function runChecks(paste: string, checks: Check[], ctx: CheckContext): CheckResult[] {
  const parsed = parse(paste);
  return checks.map((c) => runOne(c, parsed, ctx));
}

/** True when there is at least one result and none failed or errored. */
export function allChecksPass(results: CheckResult[]): boolean {
  return results.length > 0 && results.every((r) => r.status === 'pass' || r.status === 'warn');
}

/** What a check looks for, in words, for the checklist shown next to a paste box. */
export function describeCheck(check: Check, token: string): string {
  const s = (v: unknown) => code(sub(v, token));
  switch (check.kind) {
    case 'jsonValid': return 'The paste is valid JSON';
    case 'resourceExists': return `${s(check.address)} is in the state`;
    case 'resourceAbsent': return `${s(check.address)} is not in the state`;
    case 'resourceCount': return `Exactly ${check.count} ${code(check.type)} resources`;
    case 'attrEquals': return `${s(check.address)} has the expected ${code(check.path)}`;
    case 'attrMatches': return `${s(check.address)} ${code(check.path)} has the expected form`;
    case 'outputEquals': return `Output ${code(check.name)} has the expected value`;
    case 'outputSensitive': return `Output ${code(check.name)} is marked sensitive`;
    case 'planSummary': return 'The plan summary has the expected numbers';
    case 'textMatches': return applyToken(check.describe, token);
    case 'tokenPresent': return 'The output is from this attempt (contains your token)';
    case 'terraformVersion': return `Terraform ${check.min} or newer`;
  }
}

/** Built-in hints for checks that work the same way in every exercise. */
export function defaultHint(check: Check): string | undefined {
  switch (check.kind) {
    case 'jsonValid':
      return 'Copy the whole output of the command, from the first `{` to the last `}`, with nothing else around it. Run only that one command, so no other output gets mixed in.';
    case 'tokenPresent':
      return 'The output must come from this attempt. Check you ran the command in this exercise’s folder, with the starter files for this attempt; after “New attempt” the token changes, so download the starter again.';
    case 'terraformVersion':
      return 'Run `terraform version`. The exam tests Terraform 1.12; with another version the output may differ from what the checks expect.';
    default:
      return undefined;
  }
}

/** The hint to show for a failed check, with {{token}} filled in. */
export function hintFor(check: Check, token: string): string | undefined {
  const h = check.hint ?? defaultHint(check);
  return h === undefined ? undefined : applyToken(h, token);
}
