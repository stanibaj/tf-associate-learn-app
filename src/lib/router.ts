import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'exercises' }
  | { name: 'exercise'; id: string; step?: string }
  | { name: 'review' }
  | { name: 'notFound' };

/** Hash routes: #/, #/exercises, #/exercise/E3.1[/step-id], #/review */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/' || path === '') return { name: 'home' };
  if (path === '/exercises') return { name: 'exercises' };
  if (path === '/review') return { name: 'review' };
  const m = /^\/exercise\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (m?.[1]) return { name: 'exercise', id: decodeURIComponent(m[1]), ...(m[2] ? { step: decodeURIComponent(m[2]) } : {}) };
  return { name: 'notFound' };
}

export const href = {
  home: '#/',
  exercises: '#/exercises',
  review: '#/review',
  exercise: (id: string, step?: string) => `#/exercise/${encodeURIComponent(id)}${step ? `/${encodeURIComponent(step)}` : ''}`,
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
