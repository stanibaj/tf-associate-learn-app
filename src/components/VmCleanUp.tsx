/**
 * After "New attempt" in browser mode, once the VM runs: asks what to do with
 * the old attempt's containers and networks, then gets the VM ready for the new
 * one. Mounted on every exercise page, so that switching to GCP asks too.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { Variant } from '../content';
import { applyToken } from '../engine';
import { forgetOldAttempts, oldAttempts, subscribeOldAttempts } from '../storage/vmCleanup';
import { getPracticeVm, type VmState } from '../vm';
import { ensureImage, findLeftovers, portHolders, removeLeftovers, type Leftovers } from '../vm/cleanup';
import { queueStarter } from '../vm/starter';
import { useProgress } from './ProgressContext';

interface Offer extends Leftovers {
  tokens: string[];
}

interface Props {
  exerciseId: string;
  variant: Variant | undefined;
  /** The current attempt's; none before "Start exercise". */
  token: string | undefined;
}

export function VmCleanUp({ exerciseId, variant, token }: Props) {
  const vm = getPracticeVm();
  const state = useSyncExternalStore(vm.subscribe, vm.getState);
  const ready = state.phase === 'ready';
  const old = useSyncExternalStore(subscribeOldAttempts, oldAttempts);
  const { progress } = useProgress();
  const [offer, setOffer] = useState<Offer>();
  // About one boot of the VM: not shown after it.
  const [note, setNote] = useState<{ boot: VmState; tone: 'change' | 'destroy'; lines: string[] }>();
  const noteRef = useRef<HTMLDivElement>(null);
  // Read when a clean-up runs, without starting it again.
  const now = useRef({ variant, token, progress });
  useEffect(() => {
    now.current = { variant, token, progress };
  });

  // Never a current attempt's, however it got on the list (an import, say). A
  // string: another tab saves the list and then the progress, and the clean-up
  // starts when both say so.
  const inUse = Object.values(progress.exercises).map((e) => e.token);
  const pending = old
    .map((a) => a.token)
    .filter((t) => !inUse.includes(t))
    .join(' ');

  /**
   * After the choice, or when there was nothing to choose. `forget` is false
   * when a removal failed: the attempts stay on the list, to be asked about again.
   */
  async function prepare(tokens: string[], before: string[] = [], forget = true) {
    const { variant, token } = now.current;
    const lines = [...before];
    let tone: 'change' | 'destroy' = before.length ? 'destroy' : 'change';
    try {
      // This exercise's old folder. Others are moved when they are opened.
      if (token && oldAttempts().some((a) => a.exerciseId === exerciseId && tokens.includes(a.token))) {
        const files = (variant?.starterFiles ?? []).map((f) => ({ path: f.path, content: applyToken(f.content, token) }));
        await queueStarter(vm, { exerciseId, token, files });
        lines.push(`The folder for ${token} is ready. The old one was moved to ~/tf-practice/.previous, not deleted.`);
      }
      await ensureImage(vm);
      for (const { name, port } of await portHolders(vm, variant?.vm?.previewPorts ?? [])) {
        tone = 'destroy';
        lines.push(`The container ${name} still uses port ${port}, which this exercise needs. Run “docker stop ${name}” before you apply.`);
      }
    } catch (error) {
      tone = 'destroy';
      lines.push(`The VM could not be made ready: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (forget) forgetOldAttempts(tokens);
    setNote(lines.length ? { boot: vm.getState(), tone, lines } : undefined);
  }

  useEffect(() => {
    if (!ready || !pending) return;
    const tokens = pending.split(' ');
    let current = true;
    findLeftovers(vm, tokens).then(
      (found) => {
        if (!current) return;
        if (found.containers.length || found.networks.length) setOffer({ ...found, tokens });
        else void prepare(tokens);
      },
      (error: Error) => current && setNote({ boot: vm.getState(), tone: 'destroy', lines: [`Could not look for the old attempt’s containers: ${error.message}`] }),
    );
    return () => {
      current = false;
      setOffer(undefined);
    };
    // prepare() reads the rest through `now`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pending, vm]);

  const choose = async (remove: boolean) => {
    if (!offer) return;
    const problems: string[] = [];
    let removed = true;
    if (remove) {
      try {
        await removeLeftovers(vm, offer);
      } catch (error) {
        removed = false;
        problems.push(`Not everything was removed: ${error instanceof Error ? error.message : String(error)}`, 'You will be asked about it again.');
      }
    }
    await prepare(offer.tokens, problems, removed);
    // Not a newer offer, made while this one was being handled.
    setOffer((shown) => (shown === offer ? undefined : shown));
  };

  return (
    <>
      <div role="status" ref={noteRef} tabIndex={-1}>
        {note && note.boot === state && (
          <div className={`feedback ${note.tone}`}>
            {note.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
      </div>
      {offer && <LeftoversDialog offer={offer} onChoose={choose} fallback={noteRef} />}
    </>
  );
}

function LeftoversDialog({ offer, onChoose, fallback }: { offer: Offer; onChoose: (remove: boolean) => Promise<void>; fallback: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [working, setWorking] = useState(false);
  // A layout effect: its clean-up runs while the dialog is still on the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    const target = fallback.current;
    dialog?.showModal();
    return () => {
      // Closed before it goes, so the focus returns to where it was.
      dialog?.close();
      if (document.activeElement === document.body) target?.focus({ preventScroll: true });
    };
  }, [fallback]);

  const choose = (remove: boolean) => {
    if (working) return;
    setWorking(true);
    void onChoose(remove);
  };
  const list = (title: string, names: string[]) =>
    names.length > 0 && (
      <>
        <h3>{title}</h3>
        <ul>
          {names.map((name) => (
            <li key={name}>
              <code translate="no">{name}</code>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <dialog
      ref={ref}
      className="vm-dialog"
      aria-labelledby="leftovers-h"
      // Escape keeps them.
      onCancel={(e) => {
        e.preventDefault();
        choose(false);
      }}
    >
      <h2 id="leftovers-h">Left from your last attempt</h2>
      <p>These are still in the browser VM, with the old token in their name.</p>
      {list('Containers', offer.containers)}
      {list('Networks', offer.networks)}
      <p role="status" className="hint">
        {working && 'Getting the VM ready…'}
      </p>
      <div className="row actions">
        {/* First, so it has the focus when the dialog opens. */}
        <button type="button" onClick={() => choose(false)} aria-disabled={working}>
          Keep them
        </button>
        <button type="button" className="primary" onClick={() => choose(true)} aria-disabled={working}>
          Remove them
        </button>
      </div>
    </dialog>
  );
}
