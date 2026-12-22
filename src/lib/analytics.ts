import type { Route } from './router';

/**
 * Analytics with our own Umami (homelab-iac apps/umami), no cookies. Umami's
 * tracker is served from this app (public/umami.js), so the CSP still allows
 * only our own scripts next to pasted state. Everything it sends goes through
 * filterPayload(). Never pass anything the learner typed or pasted to Umami.
 */
const HOSTNAME = 'tf-associate.stab.cloud';

type Payload = Record<string, unknown>;

declare global {
  interface Window {
    umami?: { track: (name?: string, data?: Record<string, string | number | boolean>) => Promise<void> };
    umamiConfig?: Record<string, unknown>;
  }
}

/** Page views and events (`data-umami-event` or umami.track), then the load-time metrics. */
const FIELDS = ['website', 'hostname', 'language', 'screen', 'title', 'name', 'data', 'ttfb', 'fcp', 'lcp', 'cls', 'inp', 'duration'];

let page = '/';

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

function originOf(referrer: unknown): string {
  try {
    const { protocol, origin } = new URL(String(referrer));
    return protocol === 'https:' || protocol === 'http:' ? `${origin}/` : '';
  } catch {
    return '';
  }
}

/** Umami's beforeSend hook: known fields only, our page path instead of the address bar. */
export function filterPayload(type: string, payload: Payload): Payload | null {
  if (type !== 'event' && type !== 'performance') return null;
  const kept = Object.fromEntries(FIELDS.filter((f) => payload[f] !== undefined).map((f) => [f, payload[f]]));
  return { ...kept, url: page, referrer: originOf(payload.referrer) };
}

/** Loads the tracker, on the production hostname only. */
export function startAnalytics(hostname = window.location.hostname): void {
  if (hostname !== HOSTNAME || window.umamiConfig) return;
  window.umamiConfig = {
    websiteId: '94d942a9-10ce-42fb-b7ef-7bc6154e4320',
    hostUrl: 'https://stats.stab.cloud',
    domains: HOSTNAME,
    // Umami ignores hash-only navigation, so trackPage() reports the pages.
    autoPageview: false,
    performance: true,
    // Error tracking stays off: messages can quote the text being parsed.
    errors: false,
    beforeSend: filterPayload,
  };
  const script = document.createElement('script');
  script.src = '/umami.js';
  script.onload = () => void window.umami?.track();
  document.head.append(script);
}

/** Counts a page view. Before the tracker has loaded, its onload counts the current page. */
export function trackPage(path: string): void {
  page = path;
  void window.umami?.track();
}
