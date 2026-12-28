import { useEffect, useRef, useState } from 'react';
import { EXERCISES_BY_ID } from '../content';
import { applyImport, defaultSelection, previewImport, type ExerciseProgress, type ImportMode, type SavedProgress } from '../storage/progress';

function describe(e: ExerciseProgress | undefined): string {
  if (!e) return 'Not started';
  if (e.status === 'passed') return 'Passed';
  const n = e.stepsPassed.length;
  return `In progress, ${n} ${n === 1 ? 'step' : 'steps'} passed`;
}

interface Props {
  current: SavedProgress;
  incoming: SavedProgress;
  onImport: (mode: ImportMode, selected: string[]) => void;
  onCancel: () => void;
}

/** Shows what a progress file would change, and asks how to import it. Nothing changes until Import. */
export function ImportDialog({ current, incoming, onImport, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);

  const rows = previewImport(current, incoming).filter((r) => EXERCISES_BY_ID.has(r.id));
  const hasCurrent = rows.some((r) => r.here);
  // With nothing here to keep, both modes do the same; replacing also takes the file's default provider.
  const [mode, setMode] = useState<ImportMode>(hasCurrent ? 'merge' : 'replace');
  const [selected, setSelected] = useState(() => defaultSelection(rows, mode));
  const choose = (m: ImportMode) => {
    setMode(m);
    setSelected(defaultSelection(rows, m));
  };
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const after = applyImport(current, incoming, mode, selected).exercises;
  const lost = rows.filter((r) => r.here?.status === 'passed' && after[r.id]?.status !== 'passed');
  const passedAfter = rows.filter((r) => after[r.id]?.status === 'passed').length;
  const replacing = hasCurrent && mode === 'replace';
  const inFile = rows.filter((r) => r.file).map((r) => r.id);

  return (
    <dialog ref={ref} className="import-dialog" aria-labelledby="import-h" onClose={onCancel}>
      <h2 id="import-h">Import progress</h2>
      {hasCurrent ? (
        <fieldset>
          <legend>You already have progress in this browser. What should the import do?</legend>
          <label className="import-option">
            <input type="radio" name="import-mode" checked={mode === 'merge'} onChange={() => choose('merge')} />
            <strong>Keep my progress and add from the file</strong>
            <span className="hint">For each exercise, keeps whichever is further along. Passed exercises stay passed.</span>
          </label>
          <label className="import-option">
            <input type="radio" name="import-mode" checked={mode === 'replace'} onChange={() => choose('replace')} />
            <strong>Replace everything with the file</strong>
            <span className="hint">Exercises that aren’t in the file go back to not started.</span>
          </label>
        </fieldset>
      ) : (
        <p>This browser has no progress yet, so there is nothing to keep or replace.</p>
      )}
      <div aria-live="polite">
        {lost.length > 0 && (
          <p className="import-warning">
            <strong>You will lose {lost.length === 1 ? '1 passed exercise' : `${lost.length} passed exercises`}:</strong> {lost.map((r) => r.id).join(', ')}. This can’t be undone.
          </p>
        )}
        <p>
          After the import: {passedAfter} of {EXERCISES_BY_ID.size} exercises passed.
        </p>
      </div>
      {inFile.length > 0 && (
        <div className="row import-pick">
          <span>Tick the exercises to take from the file. The others stay as they are here.</span>
          <button type="button" className="small" onClick={() => setSelected(inFile)}>
            Select all
          </button>
          <button type="button" className="small" onClick={() => setSelected([])}>
            Select none
          </button>
        </div>
      )}
      {rows.length ? (
        <div className="import-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Exercise</th>
                <th scope="col">This browser</th>
                <th scope="col">File</th>
                <th scope="col">After import</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const result = after[r.id];
                const change = describe(result) === describe(r.here) ? '' : lost.includes(r) || !result ? 'destroy' : 'add';
                return (
                  <tr key={r.id}>
                    <th scope="row" title={EXERCISES_BY_ID.get(r.id)?.title}>
                      {r.file ? (
                        <label className="import-check">
                          <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggle(r.id)} />
                          {r.id}
                        </label>
                      ) : (
                        r.id
                      )}
                    </th>
                    <td>{describe(r.here)}</td>
                    <td>{describe(r.file)}</td>
                    <td className={change && `status-text ${change}`}>{describe(result)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>The file has no exercises in it.</p>
      )}
      <div className="row actions">
        <button type="button" className="primary" disabled={!replacing && !selected.length} onClick={() => onImport(mode, selected)}>
          {replacing ? 'Replace my progress' : `Import ${selected.length} ${selected.length === 1 ? 'exercise' : 'exercises'}`}
        </button>
        <button type="button" onClick={() => ref.current?.close()}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
