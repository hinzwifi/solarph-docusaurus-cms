import React, {useEffect, useRef, useState} from 'react';
import Link from '@docusaurus/Link';
import styles from './styles.module.css';

interface SearchResultItem {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  snippet?: string;
  content_type_name?: string;
}

interface WatcherQuickItem {
  slug: string;
  name: string;
  prefix: string;
  suffix: string;
  decimals: number;
  current_value: number | null;
  current_period: string;
}

function slugToDocUrl(slug: string): string {
  const cleaned = slug
    .split('/')
    .map((seg) => seg.replace(/^\d+-/, ''))
    .join('/');
  return `/docs/${cleaned}`;
}

export default function SearchBar(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [watchers, setWatchers] = useState<WatcherQuickItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || watchers.length > 0) return;
    fetch('/api/public/watchers')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {watchers?: WatcherQuickItem[]} | null) => {
        if (d?.watchers) setWatchers(d.watchers.filter((w) => w.current_value !== null));
      })
      .catch(() => {});
  }, [open, watchers.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set('q', query.trim());
        const res = await fetch(`/api/search?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {results?: SearchResultItem[]};
        if (active) setResults(data.results || []);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => setOpen(true)}
        aria-label="Search documentation"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <span>Search</span>
        <kbd className={styles.kbd}>Ctrl K</kbd>
      </button>

      {open && (
        <div
          className={styles.backdrop}
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Search docs"
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.inputRow}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                ref={inputRef}
                className={styles.input}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIdx((i) => Math.min(results.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && results[activeIdx]) {
                    e.preventDefault();
                    setOpen(false);
                    window.location.href = slugToDocUrl(results[activeIdx].slug);
                  }
                }}
                placeholder="Search guides, hardware, live rates... (↑↓ Enter)"
                enterKeyHint="search"
              />
              <button
                type="button"
                className={styles.kbd}
                onClick={() => setOpen(false)}
              >
                ESC
              </button>
            </div>

            <div className={styles.results}>
              {(() => {
                const q = query.trim().toLowerCase();
                const matchedWatchers = q
                  ? watchers.filter(
                      (w) =>
                        w.name.toLowerCase().includes(q) ||
                        w.slug.toLowerCase().includes(q) ||
                        q.includes('rate') ||
                        q.includes('kwh'),
                    )
                  : watchers.slice(0, 3);
                if (matchedWatchers.length === 0) return null;
                return (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.4rem',
                      padding: '0.5rem 0.75rem',
                      borderBottom: '1px solid var(--ifm-color-emphasis-200)',
                    }}
                  >
                    {matchedWatchers.slice(0, 4).map((w) => (
                      <span
                        key={w.slug}
                        style={{
                          fontSize: '0.76rem',
                          padding: '0.2rem 0.55rem',
                          borderRadius: 999,
                          background: 'var(--ifm-color-emphasis-100)',
                          border: '1px solid var(--ifm-color-emphasis-300)',
                        }}
                      >
                        <strong>{w.name}:</strong> {w.prefix}
                        {w.current_value?.toFixed(w.decimals)}
                        {w.suffix}
                      </span>
                    ))}
                  </div>
                );
              })()}
              {loading ? (
                <div className={styles.empty}>Searching...</div>
              ) : results.length === 0 ? (
                <div className={styles.empty}>
                  {query.trim()
                    ? `No docs found for "${query}".`
                    : 'Type to search across all published documentation.'}
                </div>
              ) : (
                results.map((item, idx) => (
                  <Link
                    key={item.id}
                    to={slugToDocUrl(item.slug)}
                    className={styles.resultItem}
                    style={
                      idx === activeIdx
                        ? {outline: '2px solid var(--ifm-color-primary)', outlineOffset: -2}
                        : undefined
                    }
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => setOpen(false)}
                  >
                    <div className={styles.resultTop}>
                      <span className={styles.resultTitle}>{item.title}</span>
                      {item.content_type_name && (
                        <span className={styles.resultType}>{item.content_type_name}</span>
                      )}
                    </div>
                    <div className={styles.resultSnippet}>
                      {(item.snippet || item.excerpt || '')
                        .replace(/<\/?mark>/g, '')
                        .slice(0, 140)}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
