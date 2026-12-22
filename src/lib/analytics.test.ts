import { afterEach, describe, expect, it, vi } from 'vitest';
import { filterPayload, pagePath, startAnalytics, trackPage } from './analytics';

const known = (id: string) => id === 'E3.1';
const PROD = 'tf-associate.stab.cloud';

afterEach(() => {
  delete window.umami;
  delete window.umamiConfig;
  document.head.querySelectorAll('script').forEach((s) => s.remove());
  trackPage('/');
});

describe('pagePath', () => {
  it('names each page', () => {
    expect(pagePath({ name: 'home' }, known)).toBe('/');
    expect(pagePath({ name: 'exercises' }, known)).toBe('/exercises');
    expect(pagePath({ name: 'review' }, known)).toBe('/review');
    expect(pagePath({ name: 'exercise', id: 'E3.1' }, known)).toBe('/exercise/E3.1');
  });

  it('leaves out the step, and never repeats text from the address bar', () => {
    expect(pagePath({ name: 'exercise', id: 'E3.1', step: 'plan' }, known)).toBe('/exercise/E3.1');
    expect(pagePath({ name: 'exercise', id: 'my-secret' }, known)).toBe('/not-found');
    expect(pagePath({ name: 'notFound' }, known)).toBe('/not-found');
  });
});

describe('filterPayload', () => {
  it('drops unknown fields, the address bar and the referrer path', () => {
    trackPage('/exercise/E3.1');
    const out = filterPayload('event', { website: 'w', title: 't', url: 'https://x/#/secret', referrer: 'https://example.com/search?q=private', paste: 'secret', id: 'someone' });
    expect(out).toEqual({ website: 'w', title: 't', url: '/exercise/E3.1', referrer: 'https://example.com/' });
  });

  it('keeps named events and load times', () => {
    expect(filterPayload('event', { name: 'start', data: { exercise: 'E3.1' }, referrer: '' })).toMatchObject({ name: 'start', data: { exercise: 'E3.1' }, referrer: '' });
    expect(filterPayload('performance', { lcp: 12, cls: 0, referrer: 'about:blank' })).toMatchObject({ lcp: 12, cls: 0, referrer: '' });
  });

  it('blocks identifying visitors, error reports and anything new', () => {
    for (const type of ['identify', 'error', 'record']) expect(filterPayload(type, { website: 'w' })).toBeNull();
  });
});

describe('startAnalytics', () => {
  it('loads nothing outside the production hostname', () => {
    startAnalytics('localhost');
    startAnalytics('tf-associate.test.stab.cloud');
    expect(document.head.querySelector('script')).toBeNull();
    expect(window.umamiConfig).toBeUndefined();
  });

  it('loads the tracker from our Umami once, with the filter and without error tracking', () => {
    startAnalytics(PROD);
    startAnalytics(PROD);
    const scripts = document.head.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.getAttribute('src')).toBe('https://stats.stab.cloud/script.js');
    expect(window.umamiConfig).toMatchObject({ beforeSend: filterPayload, errors: false, domains: PROD });
  });
});

describe('trackPage', () => {
  it('counts through Umami once it has loaded, and is quiet before', () => {
    expect(() => trackPage('/review')).not.toThrow();
    const track = vi.fn(() => Promise.resolve());
    window.umami = { track };
    trackPage('/exercises');
    expect(track).toHaveBeenCalledOnce();
  });
});
