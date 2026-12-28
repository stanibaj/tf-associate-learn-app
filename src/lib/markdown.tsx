import { createContext, Fragment, useContext, type ReactNode } from 'react';

/** Set where links to the learner's own machine mean something else (the browser VM): what such a link does instead. */
export const LocalLinks = createContext<((url: string) => (() => void) | undefined) | undefined>(undefined);

function Link({ url }: { url: string }) {
  const open = useContext(LocalLinks)?.(url);
  if (open) {
    return (
      <button type="button" className="linklike" onClick={open} aria-label={`Open preview of ${url}`}>
        {url}
      </button>
    );
  }
  // Links to the learner's own machine open in a new tab; the app makes no requests itself.
  return (
    <a href={url} target="_blank" rel="noreferrer noopener">
      {url}
    </a>
  );
}

/**
 * A deliberately small Markdown subset for exercise text: paragraphs, "- "
 * lists, ``` fenced blocks, `code`, **bold** and bare http(s) links. It builds
 * React elements (no innerHTML), so content can never inject markup.
 */
const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s)]*[^\s).,:;!?])/g;

function inline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={key}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 3) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (/^https?:\/\//.test(part)) return <Link key={key} url={part} />;
    return <Fragment key={key}>{part}</Fragment>;
  });
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push(<p key={`p${blocks.length}`}>{inline(para.join(' '), `p${blocks.length}`)}</p>);
    para = [];
  };
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (line.startsWith('```')) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) body.push(lines[i++] ?? '');
      i++;
      blocks.push(
        <pre key={`c${blocks.length}`}>
          <code>{body.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    if (/^\s*- /.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*- /.test(lines[i] ?? '')) items.push((lines[i++] ?? '').replace(/^\s*- /, ''));
      const k = `l${blocks.length}`;
      blocks.push(
        <ul key={k}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `${k}-${j}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (line.trim() === '') flush();
    else para.push(line.trim());
    i++;
  }
  flush();
  return <div className="prose">{blocks}</div>;
}

/** Inline-only rendering, for prompts and option labels. */
export function InlineMarkdown({ text }: { text: string }) {
  return <>{inline(text, 'i')}</>;
}
