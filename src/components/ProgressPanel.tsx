import { useEffect, useState, type ReactNode } from 'react';
import { courseOutline } from '../lib/outline';
import { href } from '../lib/router';
import { SIGIL } from '../lib/status';
import { useProgress } from './ProgressContext';

const DESKTOP = '(min-width: 64rem)';

export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const on = () => setDesktop(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return desktop;
}

/**
 * Side panel on exercise pages: this exercise's steps (rendered by the attempt
 * into `slotRef` through a portal) and the whole course. On a phone it collapses.
 */
export function ProgressPanel({ currentId, slotRef }: { currentId: string; slotRef: (el: HTMLElement | null) => void }) {
  const desktop = useIsDesktop();
  // Always open on desktop; on a phone it starts closed and follows the learner's toggle.
  const [phoneOpen, setPhoneOpen] = useState(false);
  const open = desktop || phoneOpen;
  return (
    <aside className="ex-aside" aria-label="Exercise progress">
      <details className="ex-aside-inner" open={open} onToggle={(e) => { if (!desktop) setPhoneOpen(e.currentTarget.open); }}>
        <summary className="ex-aside-summary">All exercises</summary>
        <CourseOutline currentId={currentId} slotRef={slotRef} />
      </details>
    </aside>
  );
}

function CourseOutline({ currentId, slotRef }: { currentId: string; slotRef: (el: HTMLElement | null) => void }) {
  const { progress } = useProgress();
  const o = courseOutline(progress, currentId);
  return (
    <nav className="nav-block" aria-labelledby="outline-h">
      <h2 id="outline-h" className="nav-h">
        Exercises <span className="nav-count">{o.passed} of {o.total} passed</span>
      </h2>
      {o.groups.map((g) => (
        <div key={g.objective} className="nav-group">
          <p className="nav-objective">
            {g.objective}. {g.name}
          </p>
          <ul className="nav-list">
            {g.items.map((i) => {
              const s = SIGIL[i.status];
              return (
                <li key={i.id} className={i.current ? 'is-current' : undefined}>
                  <a href={href.exercise(i.id)} aria-current={i.current ? 'page' : undefined}>
                    <span className={`sigil ${s.tone}`} aria-hidden="true">
                      {s.sigil}
                    </span>
                    <span>
                      <span translate="no">{i.id}</span> {i.title}
                      <span className="visually-hidden">. {s.label}{i.current ? ', you are here' : ''}.</span>
                    </span>
                  </a>
                  {i.current && <div ref={slotRef} className="nav-steps-slot" />}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export type StepNavState = 'done' | 'current' | 'locked';

export interface StepNavItem {
  label: string;
  targetId: string;
  state: StepNavState;
}

const STEP_SIGIL: Record<StepNavState, { s: string; tone: string; text: string }> = {
  done: { s: '+', tone: 'add', text: 'done' },
  current: { s: '~', tone: 'change', text: 'you are here' },
  locked: { s: '·', tone: 'none', text: 'locked until the steps before it are done' },
};

/** The open exercise's steps, nested under it in the list. Locked steps can't be jumped to. */
export function StepNav({ items, exerciseId }: { items: StepNavItem[]; exerciseId: string }): ReactNode {
  const jump = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  };
  return (
      <ol className="nav-list steps-nav" aria-label={`Steps in ${exerciseId}`}>
        {items.map((it) => {
          const s = STEP_SIGIL[it.state];
          return (
            <li key={it.targetId} className={it.state === 'current' ? 'is-current' : undefined}>
              <span className={`sigil ${s.tone}`} aria-hidden="true">
                {s.s}
              </span>
              {it.state === 'locked' ? (
                <span className="nav-locked">
                  {it.label}
                  <span className="visually-hidden">, {s.text}</span>
                </span>
              ) : (
                <button type="button" className="nav-link" onClick={() => jump(it.targetId)} aria-current={it.state === 'current' ? 'step' : undefined}>
                  {it.label}
                  {it.state === 'current' ? <span className="you-are-here">you are here</span> : <span className="visually-hidden">, {s.text}</span>}
                </button>
              )}
            </li>
          );
        })}
      </ol>
  );
}
