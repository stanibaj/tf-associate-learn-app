/**
 * What the last command in the VM's terminal printed, taken from the shell's
 * data stream (so the terminal's width and scrollback don't matter). bash marks
 * the stream with OSC 133 sequences, which the terminal doesn't show: A and B
 * around the prompt, C;<history line, base64> before a command runs, and
 * D;<exit status> when it has ended. All of it stays in memory.
 */
import { stripAnsi } from '../engine/text';

/** More output than this is dropped, so a runaway command can't fill the memory. */
export const OUTPUT_LIMIT = 1_000_000;

/**
 * bash's PROMPT_COMMAND: runs `save`, ends the last command's output, and sets
 * the other marks. The end comes after `save`, so the output is there when the
 * prompt is, not before. History has to keep every line (HISTCONTROL), or C
 * would name an earlier command.
 */
export const promptCommand = (save: string) =>
  [
    `__tf_status=$?`,
    // Silenced: what it printed would end up in the command's output.
    `{ ${save}; } >/dev/null 2>&1`,
    `printf '\\033]133;D;%d\\007' "$__tf_status"`,
    `HISTCONTROL=`,
    `HISTIGNORE=`,
    `PS0='$(printf "\\033]133;C;%s\\007" "$(HISTTIMEFORMAT= builtin history 1 | head -c 4000 | base64 -w0)")'`,
    `case $PS1 in *'133;B'*) ;; *) PS1='\\[\\033]133;A\\007\\]'"$PS1"'\\[\\033]133;B\\007\\]' ;; esac`,
  ].join('; ');

export interface FinishedCommand {
  command: string;
  /** Without colour codes, with \n line ends. Empty when truncated. */
  output: string;
  exitCode: number;
  truncated: boolean;
}

export interface CaptureState {
  /** starting: no prompt seen yet. running: a command has not ended. */
  shell: 'starting' | 'prompt' | 'running';
  /** The last command that ended. */
  last?: FinishedCommand;
}

const MARK = '\x1b]133;';
/** An unfinished mark longer than this is not one of ours. */
const MARK_LIMIT = 8192;

function decodeCommand(base64: string): string {
  try {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    // "  12  terraform plan", as `history` prints it.
    return new TextDecoder().decode(bytes).replace(/^\s*\d+\*?\s+/, '').trimEnd();
  } catch {
    return '';
  }
}

// Besides what stripAnsi knows: character sets and single-character escapes.
// eslint-disable-next-line no-control-regex
const OTHER_ESCAPES = /\u001b(?:[()][0-9A-Za-z]|[=>78M])/g;
const clean = (raw: string) => stripAnsi(raw).replace(OTHER_ESCAPES, '').replace(/\r+\n/g, '\n');

export function createCapture(onChange: (state: CaptureState) => void, limit = OUTPUT_LIMIT) {
  const decoder = new TextDecoder();
  let state: CaptureState = { shell: 'starting' };
  let pending = '';
  let running: { command: string; output: string; truncated: boolean } | undefined;

  const set = (next: CaptureState) => {
    state = next;
    onChange(state);
  };

  function collect(text: string) {
    if (!running || running.truncated) return;
    if (running.output.length + text.length > limit) running = { ...running, output: '', truncated: true };
    else running.output += text;
  }

  function mark(body: string) {
    const [kind, value = ''] = body.split(';');
    if (kind === 'C') {
      running = { command: decodeCommand(value), output: '', truncated: false };
      set({ ...state, shell: 'running' });
    } else if (kind === 'D' && running) {
      const { command, output, truncated } = running;
      running = undefined;
      // The prompt follows at once.
      set({ shell: 'prompt', last: { command, output: clean(output), truncated, exitCode: Number(value) } });
    } else if (kind === 'B' && state.shell !== 'prompt') set({ ...state, shell: 'prompt' });
  }

  return {
    getState: () => state,
    push(bytes: Uint8Array) {
      pending += decoder.decode(bytes, { stream: true });
      for (;;) {
        const at = pending.indexOf(MARK);
        if (at < 0) break;
        const end = pending.indexOf('\x07', at);
        if (end < 0 && pending.length - at <= MARK_LIMIT) {
          collect(pending.slice(0, at));
          pending = pending.slice(at);
          return;
        }
        if (end < 0) break;
        collect(pending.slice(0, at));
        mark(pending.slice(at + MARK.length, end));
        pending = pending.slice(end + 1);
      }
      // Keep what may be the start of a mark for the next chunk.
      const esc = pending.lastIndexOf('\x1b');
      const keep = esc >= 0 && MARK.startsWith(pending.slice(esc)) ? pending.length - esc : 0;
      collect(pending.slice(0, pending.length - keep));
      pending = pending.slice(pending.length - keep);
    },
  };
}
