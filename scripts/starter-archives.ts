import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runnerImport, type Connect, type Plugin } from 'vite';
import type { Exercise } from '../src/content/types';
import { tarFiles } from '../src/lib/tar.ts';

const ROOT = join(import.meta.dirname, '..');
const URL_RE = /^\/starter\/(tfx-[a-z0-9]{5})\/(E\d+\.\d+-[a-z]+\.tar)$/;

/** One tar per exercise variant, with {{token}} still in it, by file name. */
export function buildArchives(exercises: Exercise[]): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const ex of exercises) {
    for (const [provider, variant] of Object.entries(ex.variants)) {
      if (variant?.starterFiles?.length) out.set(`${ex.id}-${provider}.tar`, tarFiles(variant.starterFiles));
    }
  }
  return out;
}

/** The archives come from the exercise content itself, so they always match the files shown on the page. */
async function loadArchives() {
  const { module } = await runnerImport<{ EXERCISES: Exercise[] }>(join(ROOT, 'src/content/index.ts'), { configFile: false, root: ROOT, logLevel: 'warn' });
  return buildArchives(module.EXERCISES);
}

/** What docker/nginx.conf does in production: serve the archive with the URL's token filled in. */
function serve(read: (name: string) => Promise<Uint8Array | undefined>): Connect.NextHandleFunction {
  return (req, res, next) => {
    const m = URL_RE.exec(req.url ?? '');
    if (!m?.[1] || !m[2]) return next();
    const token = m[1];
    read(m[2]).then((tar) => {
      if (!tar) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.setHeader('Content-Type', 'application/x-tar');
      res.setHeader('Cache-Control', 'no-store');
      res.end(Buffer.from(Buffer.from(tar).toString('latin1').replaceAll('{{token}}', token), 'latin1'));
    }, next);
  };
}

/** Writes dist/starter/<id>-<provider>.tar, and serves /starter/<token>/<id>-<provider>.tar in dev and preview. */
export function starterArchives(): Plugin {
  let outDir = '';
  return {
    name: 'starter-archives',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    async generateBundle() {
      if (this.environment.name !== 'client') return;
      for (const [name, source] of await loadArchives()) this.emitFile({ type: 'asset', fileName: `starter/${name}`, source });
    },
    configureServer(server) {
      server.middlewares.use(
        serve(async (name) => {
          const { EXERCISES } = await server.ssrLoadModule('/src/content/index.ts');
          return buildArchives(EXERCISES as Exercise[]).get(name);
        }),
      );
    },
    configurePreviewServer(server) {
      server.middlewares.use(
        serve(async (name) => {
          const file = join(outDir, 'starter', name);
          return existsSync(file) ? readFileSync(file) : undefined;
        }),
      );
    },
  };
}
