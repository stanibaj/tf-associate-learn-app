import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countPageView, pagePath, pageView } from './analytics';

const known = (id: string) => id === 'E3.1';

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

describe('pageView', () => {
  it('sends exactly these fields, and only the origin of the referrer', () => {
    const body = pageView('/exercise/E3.1', 'https://example.com/search?q=private#x');
    expect(body.type).toBe('event');
    expect(Object.keys(body.payload).sort()).toEqual(['hostname', 'language', 'referrer', 'screen', 'url', 'website']);
    expect(body.payload.url).toBe('/exercise/E3.1');
    expect(body.payload.referrer).toBe('https://example.com/');
  });

  it('copes with an empty or odd referrer', () => {
    expect(pageView('/', '').payload.referrer).toBe('');
    expect(pageView('/', 'about:blank').payload.referrer).toBe('');
  });
});

describe('countPageView', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does nothing outside the production hostname', () => {
    countPageView('/', 'localhost');
    countPageView('/', 'tf-associate.test.stab.cloud');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts to our own Umami without cookies, and a failure stays silent', async () => {
    fetchMock.mockRejectedValue(new Error('blocked'));
    expect(() => countPageView('/', 'tf-associate.stab.cloud')).not.toThrow();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://stats.stab.cloud/api/send');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', credentials: 'omit' });
    await Promise.resolve();
  });
});
