import React, {useEffect, useState} from 'react';
import Link from '@docusaurus/Link';

interface PublicGlossaryEntry {
  term: string;
  definition: string;
  category: string;
  url: string;
}

let glossaryPromise: Promise<Map<string, PublicGlossaryEntry>> | null = null;
function loadGlossaryMap(): Promise<Map<string, PublicGlossaryEntry>> {
  if (!glossaryPromise) {
    glossaryPromise = fetch('/api/public/glossary')
      .then((r) => (r.ok ? r.json() : {terms: []}))
      .then((d: {terms?: PublicGlossaryEntry[]}) => {
        const m = new Map<string, PublicGlossaryEntry>();
        for (const t of d.terms || []) {
          m.set(t.term.toLowerCase(), t);
        }
        return m;
      })
      .catch(() => new Map<string, PublicGlossaryEntry>());
  }
  return glossaryPromise;
}

/**
 * #9 <GlossaryTerm term="MPPT" /> — Inline hover/click technical term tooltip.
 */
export function GlossaryTerm({
  term,
  children,
}: {
  term: string;
  children?: React.ReactNode;
}): React.ReactElement {
  const [entry, setEntry] = useState<PublicGlossaryEntry | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadGlossaryMap().then((map) => {
      if (alive) setEntry(map.get(term.toLowerCase()) || null);
    });
    return () => {
      alive = false;
    };
  }, [term]);

  return (
    <span
      style={{position: 'relative', display: 'inline-block'}}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          background: 'transparent',
          border: 'none',
          padding: 0,
          margin: 0,
          font: 'inherit',
          color: 'var(--ifm-color-primary)',
          textDecoration: 'underline dotted',
          textUnderlineOffset: '3px',
          cursor: 'help',
          fontWeight: 600,
        }}
      >
        {children || term}
      </button>
      {open && (
        <span
          role="tooltip"
          style={{
            position: 'absolute',
            bottom: '125%',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 50,
            width: '260px',
            padding: '0.65rem 0.8rem',
            borderRadius: 10,
            border: '1px solid var(--ifm-color-emphasis-300)',
            background: 'var(--ifm-background-surface-color, #ffffff)',
            color: 'var(--ifm-font-color-base)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.16)',
            fontSize: '0.8rem',
            lineHeight: 1.45,
            textAlign: 'left',
          }}
        >
          <span style={{display: 'block', fontWeight: 700, marginBottom: 3}}>
            {entry?.term || term}
            {entry?.category && (
              <span
                style={{
                  marginLeft: 6,
                  fontSize: '0.68rem',
                  padding: '0.1rem 0.35rem',
                  borderRadius: 999,
                  background: 'var(--ifm-color-emphasis-200)',
                }}
              >
                {entry.category}
              </span>
            )}
          </span>
          <span style={{display: 'block', opacity: 0.9}}>
            {entry?.definition || 'Technical term defined in the site glossary.'}
          </span>
          {entry?.url && (
            <Link to={entry.url} style={{display: 'inline-block', marginTop: 4, fontSize: '0.75rem'}}>
              Read guide →
            </Link>
          )}
        </span>
      )}
    </span>
  );
}
