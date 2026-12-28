/** /vm/manifest.json, written by vm/assemble.py. Names are relative to /vm/. */
export interface VmFile {
  name: string;
  size: number;
}

export interface VmManifest {
  rootfs: VmFile;
  totalBytes: number;
  sources: VmFile[];
  licenses: string;
}

export const vmFileUrl = (name: string) => new URL(`/vm/${name}`, location.origin).href;

/** Our own static files: the requests the app makes itself, and only after Start. */
async function get(name: string, method: 'GET' | 'HEAD'): Promise<Response> {
  // eslint-disable-next-line no-restricted-globals
  const res = await fetch(vmFileUrl(name), { method, cache: 'no-cache' });
  if (!res.ok) throw new Error(`/vm/${name}: HTTP ${res.status}`);
  return res;
}

export async function readManifest(): Promise<VmManifest> {
  return (await (await get('manifest.json', 'GET')).json()) as VmManifest;
}

/** The manifest, once the disk image it names is there too. */
export async function loadManifest(): Promise<VmManifest> {
  const manifest = await readManifest();
  await get(manifest.rootfs.name, 'HEAD');
  return manifest;
}
