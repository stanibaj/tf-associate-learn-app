import type { Route } from './router';

/**
 * Counts page views in our own Umami (homelab-iac apps/umami): no cookies, no
 * visitor id. A small request of our own instead of Umami's script, so no
 * outside code runs next to pasted state. Only the fields in pageView() are
 * sent. Never pass anything the learner typed or pasted to this module.
 */
const ENDPOINT = 'https://stats.stab.cloud/api/send';
const WEBSITE_ID = '94d942a9-10ce-42fb-b7ef-7bc6154e4320';
const HOSTNAME = 'tf-associate.stab.cloud';

/** The page's path. Unknown ids become /not-found: they are free text from the address bar. */
export function pagePath(route: Route, isExercise: (id: string) => boolean): string {
  switch (route.name) {
    case 'home':
      return '/';
    case 'exercises':
    case 'review':
      return `/${route.name}`;
    case 'exercise':
      return isExercise(route.id) ? `/exercise/${route.id}` : '/not-found';
    case 'notFound':
      return '/not-found';
  }
}

function originOf(referrer: string): string {
  try {
    const { protocol, origin } = new URL(referrer);
    return protocol === 'https:' || protocol === 'http:' ? `${origin}/` : '';
  } catch {
    return '';
  }
}

export function pageView(path: string, referrer: string) {
  return {
    type: 'event',
    payload: {
      website: WEBSITE_ID,
      hostname: HOSTNAME,
      url: path,
      referrer: originOf(referrer),
      language: navigator.language,
      screen: `${window.screen.width}x${window.screen.height}`,
    },
  };
}

/** Production only; failures (offline, ad blocker) are ignored. */
export function countPageView(path: string, hostname = window.location.hostname): void {
  if (hostname !== HOSTNAME) return;
  // The only allowed request (eslint.config.js bans fetch everywhere else).
  // eslint-disable-next-line no-restricted-globals
  void fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pageView(path, document.referrer)),
    credentials: 'omit',
    keepalive: true,
  }).catch(() => undefined);
}
