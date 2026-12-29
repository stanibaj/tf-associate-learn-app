/** The browser VM on exercise pages. `false` switches it off for everyone. */
const VM_RELEASED = true;

export type BrowserFamily = 'chromium' | 'firefox' | 'webkit';

/** The browser families E3.1 passed in (docs/DECISIONS.md). Others get the instructions for their own machine. */
const TESTED: BrowserFamily[] = ['chromium', 'firefox', 'webkit'];

/** By engine, not brand: every browser on iOS is WebKit. */
export function browserFamily(userAgent: string): BrowserFamily | undefined {
  if (/Firefox\//.test(userAgent)) return 'firefox';
  if (/(Chrome|Chromium)\//.test(userAgent)) return 'chromium';
  return /AppleWebKit\//.test(userAgent) ? 'webkit' : undefined;
}

export function vmTestedIn(userAgent: string): boolean {
  const family = browserFamily(userAgent);
  return !!family && TESTED.includes(family);
}

/** Read once: with the VM switched off, `?vm=1` before the `#` still turns it on for this page load. */
export const vmEnabled = VM_RELEASED || new URLSearchParams(window.location.search).get('vm') === '1';
