import { useEffect, useRef } from 'react';
import { EXERCISES_BY_ID } from './content';
import { ExerciseList } from './components/ExerciseList';
import { ExercisePage } from './components/ExercisePage';
import { Home } from './components/Home';
import { Review } from './components/Review';
import { countPageView, pagePath } from './lib/analytics';
import { href, useRoute, type Route } from './lib/router';

const TITLES: Record<Route['name'], string> = { home: 'Home', exercises: 'Exercises', exercise: 'Exercise', review: 'Review', notFound: 'Not found' };

export function App() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const exercise = route.name === 'exercise' ? EXERCISES_BY_ID.get(route.id) : undefined;
  const routeKey = route.name === 'exercise' ? `exercise:${route.id}` : route.name;

  useEffect(() => {
    document.title = `${exercise ? `${exercise.id} ${exercise.title}` : TITLES[route.name]} · Terraform Associate practice`;
    // Move focus to the page on navigation (not on first load), unless a step is targeted.
    if (route.name !== 'exercise' || !route.step) {
      window.scrollTo(0, 0);
      if (document.activeElement && document.activeElement !== document.body) mainRef.current?.focus({ preventScroll: true });
    }
    countPageView(pagePath(route, (id) => EXERCISES_BY_ID.has(id)));
    // Only on page change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const current = route.name === 'exercise' ? 'exercises' : route.name;
  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href={href.home}>
            <span className="brand-mark" aria-hidden="true">
              +
            </span>
            Terraform Associate practice
          </a>
          <nav aria-label="Main">
            <ul className="nav">
              <li>
                <a href={href.home} aria-current={current === 'home' ? 'page' : undefined}>Home</a>
              </li>
              <li>
                <a href={href.exercises} aria-current={current === 'exercises' ? 'page' : undefined}>Exercises</a>
              </li>
              <li>
                <a href={href.review} aria-current={current === 'review' ? 'page' : undefined}>Review</a>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1}>
        {route.name === 'home' && <Home />}
        {route.name === 'exercises' && <ExerciseList />}
        {route.name === 'review' && <Review />}
        {route.name === 'exercise' && (exercise ? <ExercisePage key={exercise.id} exercise={exercise} focusStep={route.step} /> : <NotFound />)}
        {route.name === 'notFound' && <NotFound />}
      </main>
    </>
  );
}

function NotFound() {
  return (
    <div className="column">
      <h1>Page not found</h1>
      <p>
        That page doesn’t exist. <a href={href.exercises}>See all exercises</a>.
      </p>
    </div>
  );
}
