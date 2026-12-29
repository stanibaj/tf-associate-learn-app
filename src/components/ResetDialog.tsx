import { useEffect, useRef, useState, type RefObject } from 'react';
import { forgetAllOldAttempts } from '../storage/vmCleanup';
import { getPracticeVm } from '../vm';

/**
 * "Reset environment": asks, deletes the VM's disk and starts the VM again. The
 * terminal that comes up then writes this attempt's starter files.
 */
export function ResetDialog({ onClose, fallback }: { onClose: () => void; fallback: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState('');
  useEffect(() => ref.current?.showModal(), []);

  /** Closing gives the focus back to the button that opened this, if it is still there. */
  const closed = () => {
    onClose();
    if (document.activeElement === document.body) fallback.current?.focus({ preventScroll: true });
  };

  const reset = async () => {
    const vm = getPracticeVm();
    setDeleting(true);
    try {
      await vm.deleteDisk();
    } catch (error) {
      setDeleting(false);
      setFailure(error instanceof Error ? error.message : String(error));
      return;
    }
    // Their containers went with the disk.
    forgetAllOldAttempts();
    void vm.start();
    // The button that opened this has gone with the VM it belonged to.
    ref.current?.close();
    fallback.current?.focus({ preventScroll: true });
  };

  return (
    <dialog
      ref={ref}
      className="vm-dialog"
      aria-labelledby="reset-h"
      aria-describedby="reset-what"
      onClose={closed}
      // Not half way through.
      onCancel={(e) => deleting && e.preventDefault()}
    >
      <h2 id="reset-h">Reset environment?</h2>
      <p id="reset-what">
        All files, Terraform state and containers in the browser VM are deleted, for <strong>every</strong> exercise. This can’t be undone. Your exercise progress and answers stay.
      </p>
      {failure && (
        <p className="feedback destroy" role="alert">
          Nothing was deleted. {failure}
        </p>
      )}
      <p role="status" className="hint">
        {deleting && 'Deleting the VM’s disk…'}
      </p>
      <div className="row actions">
        {/* First, so it has the focus when the dialog opens. */}
        <button type="button" onClick={() => ref.current?.close()} disabled={deleting}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={() => void reset()} disabled={deleting}>
          Delete and reset
        </button>
      </div>
    </dialog>
  );
}
