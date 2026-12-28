/** The page served on a port in the browser VM, in a dialog. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { previewDocument, type PreviewTarget } from '../lib/preview';
import { getPracticeVm } from '../vm';

export type { PreviewTarget };

const TIMEOUT_MS = 20_000;
const SIZE_LIMIT = 1_000_000;

type Loaded = { kind: 'loading' } | { kind: 'page'; status: string; doc: string; cut: boolean } | { kind: 'none'; why: string };

/** The start of the body: a container can serve any amount. */
async function read(response: Response): Promise<{ body: string; cut: boolean }> {
  const reader = response.body?.getReader();
  if (!reader) return { body: '', cut: false };
  const decoder = new TextDecoder();
  let body = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return { body: body + decoder.decode(), cut: false };
    size += value.byteLength;
    body += decoder.decode(value, { stream: true });
    if (size > SIZE_LIMIT) {
      void reader.cancel().catch(() => {});
      return { body, cut: true };
    }
  }
}

async function load({ port, path }: PreviewTarget): Promise<Loaded> {
  const vm = getPracticeVm();
  if (vm.getState().phase !== 'ready') return { kind: 'none', why: 'The VM isn’t running. Start it under Set up, then refresh.' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const request = vm.fetch(port, path).then(async (response) => {
      const { body, cut } = await read(response);
      return { kind: 'page' as const, status: `HTTP ${response.status} ${response.statusText}`.trim(), doc: previewDocument(body, response.headers.get('content-type') ?? ''), cut };
    });
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)));
    return await Promise.race([request, late]);
  } catch {
    return { kind: 'none', why: `Nothing answered on port ${port}. Run “docker ps” in the terminal to see whether a container publishes it.` };
  } finally {
    clearTimeout(timer);
  }
}

export function Preview({ target, onClose }: { target: PreviewTarget; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const request = useRef(0);
  const address = `http://localhost:${target.port}${target.path}`;

  const fetchPage = useCallback(() => {
    const mine = ++request.current;
    void load(target).then((next) => {
      if (mine === request.current) setLoaded(next);
    });
  }, [target]);
  const refresh = () => {
    setLoaded({ kind: 'loading' });
    fetchPage();
  };

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    fetchPage();
  }, [fetchPage]);

  return (
    <dialog ref={dialog} className="preview" aria-labelledby="preview-h" onClose={onClose}>
      <h2 id="preview-h">Preview</h2>
      <p>
        <code translate="no">{address}</code>
      </p>
      <p role="status">
        {loaded.kind === 'loading' && 'Loading…'}
        {loaded.kind === 'page' && `${loaded.status}${loaded.cut ? '. The page is long: only its start is shown.' : ''}`}
        {loaded.kind === 'none' && loaded.why}
      </p>
      <p className="row">
        <button type="button" onClick={refresh}>
          Refresh
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </p>
      {loaded.kind === 'page' && (
        <>
          <p className="hint">Shown without scripts, styles or links.</p>
          <iframe title={`Page served on port ${target.port}`} sandbox="" srcDoc={loaded.doc} />
        </>
      )}
    </dialog>
  );
}
