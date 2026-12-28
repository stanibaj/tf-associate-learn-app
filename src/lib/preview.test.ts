import { previewDocument, previewTarget } from './preview';

describe('issue 22: the preview', () => {
  it('takes only localhost links with a listed port', () => {
    expect(previewTarget('http://localhost:8080', [8080])).toEqual({ port: 8080, path: '/' });
    expect(previewTarget('http://127.0.0.1:8080/a?b=1', [8080])).toEqual({ port: 8080, path: '/a?b=1' });
    for (const url of ['http://localhost:9000', 'https://localhost:8080', 'http://example.com:8080', 'http://localhost.example.com:8080']) expect(previewTarget(url, [8080])).toBeUndefined();
  });

  it('removes what would run, load or lead somewhere', () => {
    const doc = previewDocument(
      `<head><meta http-equiv="refresh" content="0;url=http://x.test/"><link rel="preconnect" href="http://x.test"><base href="http://x.test/"><style>body{}</style></head>
       <body onload="a()" background="http://x.test/b"><script>a()</script><img src="http://x.test/i" srcset="/j 2x"><img src="data:image/png;base64,AA=="><a href="http://x.test/">link</a><iframe src="/"></iframe><svg><image xlink:href="http://x.test/k"/><rect fill="url(http://x.test/f)" style="x:y"/></svg><h1>Kept</h1>`,
      'text/html',
    );
    expect(doc).not.toMatch(/x\.test|<script|<style|<iframe|<link|<base|onload|style=|srcset/);
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain('data:image/png');
    expect(doc).toContain('<h1>Kept</h1>');
  });

  it('shows anything else as text', () => {
    expect(previewDocument('{"a":"<script>"}', 'application/json')).toContain('<pre>{"a":"&lt;script&gt;"}</pre>');
  });
});
