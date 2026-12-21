import { memo, useMemo } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-hcl';
import { CopyButton } from './CopyButton';

/** A starter file with HCL highlighting. Prism escapes the source before adding spans. */
export const CodeBlock = memo(function CodeBlock({ path, content }: { path: string; content: string }) {
  const html = useMemo(() => {
    const grammar = /\.(tf|tfvars|hcl)$/.test(path) ? Prism.languages.hcl : undefined;
    return grammar ? Prism.highlight(content, grammar, 'hcl') : Prism.util.encode(content).toString();
  }, [path, content]);
  return (
    <figure className="code-block">
      <figcaption className="code-block-head">
        <span>{path}</span>
        <CopyButton text={content} label={`Copy ${path}`} />
      </figcaption>
      <pre>
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </figure>
  );
});
