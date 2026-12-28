/**
 * xterm.js 6 styles itself with <style> elements and style attributes, which our
 * CSP (style-src 'self') blocks. The CSSOM does the same job and is allowed, so
 * both are rerouted to it (docs/DECISIONS.md). Check this when upgrading
 * xterm.js: e2e/vm-terminal.spec.ts fails on any CSP violation.
 */

/** Stands in for a <style> element: its text becomes a constructed stylesheet. */
function sheetElement(): HTMLElement {
  const element = document.createElement('template');
  const sheet = new CSSStyleSheet();
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  Object.defineProperty(element, 'textContent', { set: (css: string) => sheet.replaceSync(css) });
  element.remove = () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    Element.prototype.remove.call(element);
  };
  return element;
}

/** Runs `open` (Terminal.open, which makes all its style elements) with stand-ins for them. */
export function openWithoutStyleElements(open: () => void): void {
  // xterm sets the colours of text on <span>s with setAttribute('style', …), at every render.
  HTMLSpanElement.prototype.setAttribute = function (this: HTMLSpanElement, name: string, value: string) {
    if (name === 'style') this.style.cssText = value;
    else Element.prototype.setAttribute.call(this, name, value);
  };
  const createElement = document.createElement;
  document.createElement = function (this: Document, tag: string, options?: ElementCreationOptions) {
    if (tag !== 'style') return createElement.call(this, tag, options);
    // sheetElement() makes an element itself, which is not a <style>.
    return sheetElement();
  } as typeof document.createElement;
  try {
    open();
  } finally {
    document.createElement = createElement;
  }
}
