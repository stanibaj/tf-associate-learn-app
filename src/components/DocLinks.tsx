import type { DocLink } from '../content';

/** Links to official docs. They open in a new tab, so the learner keeps their place in the exercise. */
export function DocLinks({ links, compact = false }: { links: DocLink[]; compact?: boolean }) {
  if (!links.length) return null;
  return (
    <ul className={compact ? 'doc-links compact' : 'doc-links'}>
      {links.map((d) => (
        <li key={d.url}>
          <a href={d.url} target="_blank" rel="noreferrer noopener">
            {d.label}
            <span aria-hidden="true" className="ext">
              ↗
            </span>
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
