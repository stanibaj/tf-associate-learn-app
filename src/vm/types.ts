/**
 * The browser VM's API, without React. The exercise page uses it through
 * getPracticeVm() (index.ts); tests use createFakeVm() (fake.ts).
 */

export type VmFailure =
  | 'unsupported-browser'
  /** The VM's files are missing, or their download failed. */
  | 'files-unavailable'
  | 'not-enough-storage'
  | 'disk-in-use'
  /** The data disk is damaged, or this image can't use it. Deleting it helps. */
  | 'disk-unusable'
  | 'boot-timeout'
  /** Anything else: the VM didn't start, or died while running. */
  | 'vm-error';

export class VmError extends Error {
  readonly reason: VmFailure;
  constructor(reason: VmFailure, message: string) {
    super(message);
    this.name = 'VmError';
    this.reason = reason;
  }
}

export type VmState =
  | { phase: 'idle' }
  /** totalBytes is 0 while unknown. The disk image is read later, as needed. */
  | { phase: 'downloading'; loadedBytes: number; totalBytes: number }
  | { phase: 'starting'; step: string }
  | { phase: 'ready'; startMs: number }
  | { phase: 'failed'; reason: VmFailure; message: string };

export interface RunOptions {
  cwd?: string;
  /** Sent to the command's standard input. */
  input?: string;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  /** null when a signal ended the command. */
  exitCode: number | null;
  signal: number | null;
  ms: number;
}

export interface ShellOptions {
  cols?: number;
  rows?: number;
  cwd?: string;
  /** Marks where commands start and end in the output (lib/terminalCapture.ts). */
  markCommands?: boolean;
}

export interface Shell {
  /** Returns the unsubscribe function. Output from before the first listener is kept for it. */
  onData(listener: (bytes: Uint8Array) => void): () => void;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  close(): void;
  /** Settles when the shell has ended. */
  exited: Promise<void>;
}

export interface PracticeVm {
  getState(): VmState;
  /** Called after every state change (fits useSyncExternalStore). Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Settles once ready, failed or stopped; it never rejects: read the state. */
  start(): Promise<void>;
  /** Before start(): the most it downloads, in bytes. Boots nothing. Throws VmError when the VM can't run here. */
  probe(): Promise<number>;
  stop(): Promise<void>;
  /** start() again after a failure. */
  retry(): Promise<void>;
  /** A bash command line, as the VM's ordinary user. What it did is saved when this resolves. */
  run(command: string, options?: RunOptions): Promise<RunResult>;
  openShell(options?: ShellOptions): Promise<Shell>;
  /** GET from a port on the VM's localhost. */
  fetch(port: number, path?: string): Promise<Response>;
  /** Stops the VM and deletes the data disk: files, state and containers. Throws VmError "disk-in-use". */
  deleteDisk(): Promise<void>;
}

/** A booted VM, as a VmHost gives it. */
export interface Guest {
  exec(command: string, options?: RunOptions): Promise<Omit<RunResult, 'ms'>>;
  /** Resolves once everything written so far is on the data disk. */
  sync(): Promise<void>;
  openShell(options?: ShellOptions): Promise<Shell>;
  fetch(port: number, path: string): Promise<Response>;
  stop(): Promise<void>;
}

export interface BootOptions {
  signal: AbortSignal;
  onDownload(loadedBytes: number, totalBytes: number): void;
  onStep(step: string): void;
  /** The running VM can't go on. */
  onFatal(error: VmError): void;
}

/** What the VM needs from the browser. Every method may throw a VmError. */
export interface VmHost {
  /** What the browser itself can tell, without downloading any of unkernel. */
  checkBrowser(): Promise<void>;
  /** checkBrowser() and unkernel's own check. Downloads unkernel's code. */
  checkSupport(): Promise<void>;
  /** The most a start downloads, from the manifest alone. */
  downloadSize(): Promise<number>;
  /** Take the data disk for this tab: the release function, or null when another tab has it. */
  lockDisk(): Promise<(() => void) | null>;
  checkFiles(): Promise<void>;
  checkStorage(): Promise<void>;
  boot(options: BootOptions): Promise<Guest>;
  /** Only while holding the lock, with no VM running. */
  deleteDisk(): Promise<void>;
}
