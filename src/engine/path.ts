export type PathResult = { found: true; value: unknown } | { found: false };

/** Parse 'ports[0].external' into ['ports', 0, 'external']. */
export function parsePath(path: string): (string | number)[] {
  const parts: (string | number)[] = [];
  for (const seg of path.split('.')) {
    const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(seg);
    if (!m) throw new Error(`Bad path segment: ${seg}`);
    if (m[1]) parts.push(m[1]);
    for (const idx of (m[2] ?? '').matchAll(/\[(\d+)\]/g)) parts.push(Number(idx[1]));
  }
  return parts;
}

export function getPath(obj: unknown, path: string): PathResult {
  let cur: unknown = obj;
  for (const key of parsePath(path)) {
    if (typeof key === 'number') {
      if (!Array.isArray(cur) || key >= cur.length) return { found: false };
      cur = cur[key];
    } else {
      if (cur === null || typeof cur !== 'object' || Array.isArray(cur) || !(key in cur)) return { found: false };
      cur = (cur as Record<string, unknown>)[key];
    }
  }
  return { found: true, value: cur };
}
