import { strToU8 } from 'fflate';

const BLOCK = 512;

/** A plain ustar archive. Uncompressed on purpose: nginx fills in the token while serving it (docker/nginx.conf). */
export function tarFiles(files: { path: string; content: string }[]): Uint8Array {
  const parts = files.flatMap((f) => {
    const data = strToU8(f.content);
    const body = new Uint8Array(Math.ceil(data.length / BLOCK) * BLOCK);
    body.set(data);
    return [header(f.path, data.length), body];
  });
  parts.push(new Uint8Array(2 * BLOCK)); // end of archive
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function header(path: string, size: number): Uint8Array {
  const h = new Uint8Array(BLOCK);
  const name = strToU8(path);
  if (name.length > 100) throw new Error(`Path too long for a tar header: ${path}`);
  const put = (offset: number, text: string) => h.set(strToU8(text), offset);
  const octal = (offset: number, width: number, n: number) => put(offset, n.toString(8).padStart(width - 1, '0'));
  h.set(name, 0);
  octal(100, 8, 0o644);
  octal(108, 8, 0); // uid
  octal(116, 8, 0); // gid
  octal(124, 12, size);
  octal(136, 12, Date.UTC(2026, 0, 1) / 1000); // fixed mtime, so builds are reproducible
  put(148, '        '); // the checksum counts its own field as spaces
  put(156, '0'); // regular file
  put(257, 'ustar\0' + '00');
  put(148, h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ');
  return h;
}
