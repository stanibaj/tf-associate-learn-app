import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { loadProgress, saveProgress, type SavedProgress } from '../storage/progress';

interface ProgressApi {
  progress: SavedProgress;
  /** Apply a change and persist it. Storage failures are ignored: the app works in memory. */
  update: (fn: (p: SavedProgress) => SavedProgress) => void;
  replace: (p: SavedProgress) => void;
}

const Ctx = createContext<ProgressApi | null>(null);

export function ProgressProvider({ children, initial }: { children: ReactNode; initial?: SavedProgress }) {
  const [progress, setProgress] = useState<SavedProgress>(() => initial ?? loadProgress());
  const update = useCallback((fn: (p: SavedProgress) => SavedProgress) => {
    setProgress((prev) => {
      const next = fn(prev);
      saveProgress(next);
      return next;
    });
  }, []);
  const replace = useCallback((p: SavedProgress) => {
    saveProgress(p);
    setProgress(p);
  }, []);
  const api = useMemo(() => ({ progress, update, replace }), [progress, update, replace]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useProgress(): ProgressApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProgress outside ProgressProvider');
  return v;
}
