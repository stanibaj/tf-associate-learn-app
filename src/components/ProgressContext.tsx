import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadProgress, PROGRESS_KEY, readStored, saveProgress, type SavedProgress } from '../storage/progress';

interface ProgressApi {
  progress: SavedProgress;
  /** Apply a change and persist it. Storage failures are ignored: the app works in memory. */
  update: (fn: (p: SavedProgress) => SavedProgress) => void;
  replace: (p: SavedProgress) => void;
}

const Ctx = createContext<ProgressApi | null>(null);

export function ProgressProvider({ children, initial }: { children: ReactNode; initial?: SavedProgress }) {
  const [progress, setProgress] = useState<SavedProgress>(() => initial ?? loadProgress());
  // The latest progress in this tab, and whether storage holds it too.
  const current = useRef(progress);
  const stored = useRef(true);

  const replace = useCallback((p: SavedProgress) => {
    current.current = p;
    stored.current = saveProgress(p);
    setProgress(p);
  }, []);
  // Another tab may have saved since this one last did, so change what is stored
  // now, not this tab's copy. When storage doesn't work, memory is all there is.
  const update = useCallback(
    (fn: (p: SavedProgress) => SavedProgress) => replace(fn((stored.current && readStored()) || current.current)),
    [replace],
  );
  // Show what other tabs save.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== PROGRESS_KEY) return;
      const p = readStored();
      if (!p) return;
      current.current = p;
      setProgress(p);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const api = useMemo(() => ({ progress, update, replace }), [progress, update, replace]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useProgress(): ProgressApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProgress outside ProgressProvider');
  return v;
}
