import type { StateResource } from './types';

interface ModuleJson {
  resources?: { address?: string; type?: string; name?: string; values?: Record<string, unknown> }[];
  child_modules?: ModuleJson[];
}

function collect(mod: ModuleJson | undefined, out: StateResource[]): void {
  if (!mod) return;
  for (const r of mod.resources ?? []) {
    if (typeof r.address !== 'string') continue;
    out.push({ address: r.address, type: r.type ?? '', name: r.name ?? '', values: r.values ?? {} });
  }
  for (const child of mod.child_modules ?? []) collect(child, out);
}

/**
 * Flatten `terraform show -json` into one list keyed by full address,
 * including every child module level. A missing `values` key is an empty state.
 */
export function resourcesFromShowJson(json: unknown): StateResource[] {
  if (json === null || typeof json !== 'object') return [];
  const values = (json as { values?: { root_module?: ModuleJson } }).values;
  const out: StateResource[] = [];
  collect(values?.root_module, out);
  return out;
}

// A resource address: optional module path, then [data.]type.name with optional index.
const ADDRESS_RE = /^(module\.[A-Za-z_][\w-]*(\[[^\]]+\])?\.)*(data\.)?[A-Za-z_][\w-]*\.[A-Za-z_][\w-]*(\[[^\]]+\])?$/;

/** `terraform state list`: one address per line; other lines are ignored. */
export function parseStateList(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => ADDRESS_RE.test(l));
}

/** Resource type from an address, e.g. module.a.docker_container.web[0] -> docker_container. */
export function typeFromAddress(address: string): string {
  const parts = address.replace(/\[[^\]]*\]/g, '').split('.');
  return parts[parts.length - 2] ?? '';
}
