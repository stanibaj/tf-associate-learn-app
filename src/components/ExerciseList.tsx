import { EXERCISES, OBJECTIVES, type Objective } from '../content';
import { href } from '../lib/router';
import { PROVIDER_LABEL, SIGIL, exerciseStatus, providersOf } from '../lib/status';
import { useProgress } from './ProgressContext';

export function ExerciseList() {
  const { progress } = useProgress();
  const groups = (Object.keys(OBJECTIVES).map(Number) as Objective[]).map((o) => ({ o, list: EXERCISES.filter((e) => e.objective === o) }));
  return (
    <div className="column">
      <h1>Exercises</h1>
      <p className="lede">
        Grouped by exam objective. <span className="sigil add">+</span> passed, <span className="sigil change">~</span> in progress, <span className="sigil none">·</span> not started.
      </p>
      {groups.map(({ o, list }) => (
        <section key={o} className="exercise-group" aria-labelledby={`obj-${o}`}>
          <h2 id={`obj-${o}`}>
            <span className="objective-num">{o}</span> {OBJECTIVES[o]}
          </h2>
          {list.length === 0 ? (
            <p className="hint">Exercises for this objective are coming in the next release.</p>
          ) : (
            <ul className="exercise-rows">
              {list.map((e) => {
                const st = SIGIL[exerciseStatus(progress, e.id)];
                const providers = providersOf(e);
                return (
                  <li key={e.id}>
                    <a href={href.exercise(e.id)}>
                      <span className={`sigil ${st.tone}`} aria-hidden="true">
                        {st.sigil}
                      </span>
                      <span className="exercise-id" translate="no">
                        {e.id}
                      </span>
                      <span className="exercise-title">
                        {e.title}
                        <span className="visually-hidden">. {st.label}.</span>
                      </span>
                      <span className="exercise-meta">
                        {e.minutes} min · {providers.length ? providers.map((p) => PROVIDER_LABEL[p]).join(', ') : 'Concept only'}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
