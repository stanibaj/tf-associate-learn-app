import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { OS_LABEL, detectOs, type Os } from '../lib/shell';

/** Which shell to show commands for. Guessed from the browser; kept in memory only, not saved as progress. */
const Ctx = createContext<{ os: Os; setOs: (os: Os) => void } | null>(null);

export function OsProvider({ children }: { children: ReactNode }) {
  const [os, setOs] = useState<Os>(() => detectOs(navigator.userAgent));
  const value = useMemo(() => ({ os, setOs }), [os]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOs() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useOs outside OsProvider');
  return v;
}

export function OsSwitch({ name }: { name: string }) {
  const { os, setOs } = useOs();
  return (
    <fieldset>
      <legend className="visually-hidden">Commands for</legend>
      <div className="segmented small">
        {(['unix', 'windows'] as const).map((o) => (
          <label key={o}>
            <input type="radio" name={name} value={o} checked={os === o} onChange={() => setOs(o)} />
            {OS_LABEL[o]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
