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

export async function loadManifest(): Promise<VmManifest> {
  // Our own static file: the one request the app makes itself, and only after Start.
  // eslint-disable-next-line no-restricted-globals
  const res = await fetch('/vm/manifest.json');
  if (!res.ok) throw new Error(`/vm/manifest.json: HTTP ${res.status}. Are the VM files built (npm run vm:build)?`);
  return (await res.json()) as VmManifest;
}
