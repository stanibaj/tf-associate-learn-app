import { createReadStream, statSync } from 'node:fs';
import { join, normalize, resolve, sep } from 'node:path';
import type { Connect, Plugin } from 'vite';

/** Where "npm run vm:build" puts the VM files. */
const FOLDER = resolve(import.meta.dirname, '../vm/dist');

/** What docker/nginx.conf does in production: serve /vm/, with range requests. */
function serve(): Connect.NextHandleFunction {
  return (req, res, next) => {
    const path = (req.url ?? '').split('?')[0] ?? '';
    if (!path.startsWith('/vm/')) return next();
    const file = normalize(join(FOLDER, path.slice('/vm/'.length)));
    const stat = file.startsWith(FOLDER + sep) ? statSync(file, { throwIfNoEntry: false }) : undefined;
    if (!stat?.isFile()) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : file.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Last-Modified', stat.mtime.toUTCString());
    res.setHeader('Cache-Control', 'no-cache');
    let start = 0;
    let end = stat.size - 1;
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (range) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
      if (start > end) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${stat.size}`);
        res.end();
        return;
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    }
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD' || stat.size === 0) res.end();
    else createReadStream(file, { start, end }).pipe(res);
  };
}

/** Serves vm/dist at /vm/ in dev and preview. A build doesn't need it. */
export function vmFiles(): Plugin {
  return {
    name: 'vm-files',
    configureServer(server) {
      server.middlewares.use(serve());
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve());
    },
  };
}

/**
 * "virtual:unkernel-url" is the URL of unkernel's JavaScript. A browser may
 * remember a failed import() of a URL until the page is reloaded, so a retry
 * needs that URL to add a query to (src/vm/machine.ts).
 */
export function unkernelUrl(): Plugin {
  const id = 'virtual:unkernel-url';
  let build = false;
  return {
    name: 'unkernel-url',
    configResolved(config) {
      build = config.command === 'build';
    },
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(loaded) {
      if (loaded !== `\0${id}`) return undefined;
      if (!build) return "export default '/@id/unkernel';";
      const chunk = this.emitFile({ type: 'chunk', id: 'unkernel', preserveSignature: 'allow-extension' });
      return `export default import.meta.ROLLUP_FILE_URL_${chunk};`;
    },
  };
}
