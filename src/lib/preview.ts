/**
 * The page a container serves in the VM, made safe to show: it is untrusted.
 * Preview.tsx puts the result in an iframe with an empty sandbox, so it can run
 * no script and reach nothing of ours. Here it also loses whatever would load
 * or lead somewhere, and gets a CSP of its own.
 */
export interface PreviewTarget {
  port: number;
  path: string;
}

/** A link to one of the VM's ports on localhost, or nothing. */
export function previewTarget(url: string, ports: number[]): PreviewTarget | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const port = Number(parsed.port || 80);
  if (parsed.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(parsed.hostname) || !ports.includes(port)) return undefined;
  return { port, path: parsed.pathname + parsed.search };
}

const POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:">`;
const REMOVE = 'script, style, link, meta, base, iframe, frame, frameset, object, embed, template, noscript, animate, set';
const URL_ATTRIBUTES = new Set(['href', 'src', 'srcset', 'action', 'formaction', 'background', 'poster', 'ping', 'data', 'srcdoc']);

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function previewDocument(body: string, contentType: string): string {
  if (contentType && !/html/i.test(contentType)) return `<!doctype html>${POLICY}<pre>${escape(body)}</pre>`;
  // A parsed document is inert: nothing in it runs or loads.
  const page = new DOMParser().parseFromString(body, 'text/html');
  for (const element of page.querySelectorAll(REMOVE)) element.remove();
  for (const element of page.querySelectorAll('*')) {
    for (const { name, value } of [...element.attributes]) {
      const local = name.toLowerCase().split(':').pop() ?? '';
      const embedded = local === 'src' && /^data:image\//i.test(value);
      if (name.startsWith('on') || name === 'style' || (URL_ATTRIBUTES.has(local) && !embedded) || /url\s*\(/i.test(value)) element.removeAttribute(name);
    }
  }
  return `<!doctype html>${POLICY}${page.documentElement.outerHTML}`;
}
