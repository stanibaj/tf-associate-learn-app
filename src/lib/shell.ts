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

/** The learner's home folder in the browser VM. */
export const VM_HOME = '/home/user';
/** Beside the starter files: whose attempt the folder is. Terraform ignores it. */
export const TOKEN_FILE = '.tf-practice-token';

export const vmFolder = (exerciseId: string, home = VM_HOME) => {
  if (!/^E\d+\.\d+$/.test(exerciseId)) throw new Error(`Unsafe exercise id: ${exerciseId}`);
  assertHome(home);
  return `${home}/tf-practice/${exerciseId}`;
};

function assertHome(home: string): void {
  if (!/^(\/[A-Za-z0-9._-]+)+$/.test(home)) throw new Error(`Unsafe home folder: ${home}`);
}

function assertToken(token: string): void {
  if (!/^tfx-[a-z0-9]{5}$/.test(token)) throw new Error(`Unsafe token: ${token}`);
}

/** A starter file's path: relative, inside the folder, and not the token file. */
function assertPath(path: string): void {
  const ok = path.split('/').every((part) => SAFE.test(part) && part !== '.' && part !== '..' && !part.startsWith('-'));
  if (!ok || path === TOKEN_FILE) throw new Error(`Unsafe file path: ${path}`);
}

/**
 * Bash that gets the VM's exercise folder ready and prints "keep" when it
 * already belongs to this token (the learner may have edited it). Otherwise it
 * moves what is there to tf-practice/.previous/, never deleting anything, makes
 * an empty folder and prints "new".
 */
export function vmPrepareScript(exerciseId: string, token: string, home = VM_HOME): string {
  const dir = vmFolder(exerciseId, home);
  assertToken(token);
  return `set -eu
dir=${dir}
old=$(cat "$dir/${TOKEN_FILE}" 2>/dev/null || true)
if [ "$old" = ${token} ]; then echo keep; exit 0; fi
if [ -e "$dir" ] && ! rmdir "$dir" 2>/dev/null; then
  [[ $old =~ ^tfx-[a-z0-9]{5}$ ]] || old=unknown
  mkdir -p ${home}/tf-practice/.previous
  to=${home}/tf-practice/.previous/${exerciseId}-$old
  n=2
  while [ -e "$to" ]; do to=${home}/tf-practice/.previous/${exerciseId}-$old-$n; n=$((n + 1)); done
  mv "$dir" "$to"
fi
mkdir -p "$dir"
echo new`;
}

/** Writes one starter file from standard input. */
export function vmWriteCommand(exerciseId: string, path: string, home = VM_HOME): string {
  const file = `${vmFolder(exerciseId, home)}/${path}`;
  assertPath(path);
  return `mkdir -p ${file.slice(0, file.lastIndexOf('/'))} && cat > ${file}`;
}

/** Run last: a folder cut off half written has no token file, so it is written again. */
export function vmMarkCommand(exerciseId: string, token: string, home = VM_HOME): string {
  assertToken(token);
  return `echo ${token} > ${vmFolder(exerciseId, home)}/${TOKEN_FILE}`;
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

/**
 * The fewest columns the page's terminal has. The VM's terraform wraps its
 * messages at 78 (vm/rootfs/usr/local/bin/terraform), which this leaves room
 * for; narrower, and it would split phrases that checks need on one line.
 */
export const TERMINAL_MIN_COLS = 80;
