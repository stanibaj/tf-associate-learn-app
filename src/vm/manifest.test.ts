import { browserHost } from './machine';

/** jsdom's origin, with a fake /vm/. */
function serve(files: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) => {
    const body = files[new URL(url).pathname];
    return body === undefined ? new Response('', { status: 404 }) : new Response(JSON.stringify(body));
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('the VM files', () => {
  const manifest = { rootfs: { name: 'rootfs.erofs', size: 1 } };

  it('fail as "files-unavailable" without a manifest or image, and pass once served', async () => {
    const host = browserHost();
    serve({});
    await expect(host.checkFiles()).rejects.toMatchObject({ reason: 'files-unavailable' });
    serve({ '/vm/manifest.json': manifest });
    await expect(host.checkFiles()).rejects.toMatchObject({ reason: 'files-unavailable' });
    serve({ '/vm/manifest.json': manifest, '/vm/rootfs.erofs': '' });
    await expect(host.checkFiles()).resolves.toBeUndefined();
  });

  it('fail as "files-unavailable" when the download breaks', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(browserHost().checkFiles()).rejects.toMatchObject({ reason: 'files-unavailable' });
  });
});
