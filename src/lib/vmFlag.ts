/** The browser VM on exercise pages is not released yet. */
const VM_RELEASED = false;

/** Read once: `?vm=1` before the `#` turns it on for this page load. */
export const vmEnabled = VM_RELEASED || new URLSearchParams(window.location.search).get('vm') === '1';
