/** Shell snippets for setting up an exercise folder. unix = bash/zsh on Linux and macOS; windows = PowerShell. */
export type Os = 'unix' | 'windows';

export const OS_LABEL: Record<Os, string> = { unix: 'Linux / macOS', windows: 'Windows (PowerShell)' };

// Only characters that need no quoting in either shell, so the snippets are safe to paste.
const SAFE = /^[A-Za-z0-9._-]+$/;

function assertSafe(value: string): void {
  if (!SAFE.test(value)) throw new Error(`Unsafe value for a shell command: ${value}`);
}

export function folderCommands(os: Os, exerciseId: string, zipName: string): { makeFolder: string; unzip: string } {
  assertSafe(exerciseId);
  assertSafe(zipName);
  if (os === 'windows') {
    const dir = `"$HOME\\tf-practice\\${exerciseId}"`;
    return {
      makeFolder: `New-Item -ItemType Directory -Force ${dir} | Out-Null; Set-Location ${dir}`,
      unzip: `Expand-Archive -Force "$HOME\\Downloads\\${zipName}" -DestinationPath .`,
    };
  }
  const dir = `~/tf-practice/${exerciseId}`;
  return { makeFolder: `mkdir -p ${dir} && cd ${dir}`, unzip: `unzip -o ~/Downloads/${zipName} -d .` };
}

export interface StarterRef {
  /** Where the app is served from, e.g. https://tf-associate.stab.cloud. */
  origin: string;
  exerciseId: string;
  provider: string;
  token: string;
}

/** Served by nginx (docker/nginx.conf), and by scripts/starter-archives.ts in dev and preview. */
export function starterUrl({ origin, exerciseId, provider, token }: StarterRef): string {
  if (!/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(origin)) throw new Error(`Unsafe origin for a shell command: ${origin}`);
  [exerciseId, provider, token].forEach(assertSafe);
  return `${origin}/starter/${token}/${exerciseId}-${provider}.tar`;
}

/** One line: make the exercise folder, move into it, download the starter files and unpack them. */
export function starterCommand(os: Os, ref: StarterRef): string {
  const url = starterUrl(ref);
  if (os === 'windows') {
    // PowerShell 5.1 has no && and corrupts binary data in pipes, so this goes through a file.
    // The .exe matters: there, plain `curl` is an alias for Invoke-WebRequest.
    return `$d = "$HOME\\tf-practice\\${ref.exerciseId}"; New-Item -ItemType Directory -Force $d | Out-Null; Set-Location $d; curl.exe -fsSLo starter.tar ${url}; if ($?) { tar.exe -xf starter.tar; Remove-Item starter.tar }`;
  }
  const dir = `~/tf-practice/${ref.exerciseId}`;
  return `mkdir -p ${dir} && cd ${dir} && curl -fsSL ${url} | tar -xf -`;
}

/** One-time: share downloaded providers between exercise folders (verified with Terraform 1.12.2). */
export function pluginCacheCommand(os: Os): string {
  if (os === 'windows') {
    const dir = '"$env:APPDATA\\terraform.d\\plugin-cache"';
    return `New-Item -ItemType Directory -Force ${dir} | Out-Null; setx TF_PLUGIN_CACHE_DIR ${dir}`;
  }
  return `mkdir -p ~/.terraform.d/plugin-cache && echo 'export TF_PLUGIN_CACHE_DIR="$HOME/.terraform.d/plugin-cache"' >> ~/.bashrc`;
}

export function detectOs(userAgent: string): Os {
  return /Windows/i.test(userAgent) ? 'windows' : 'unix';
}
