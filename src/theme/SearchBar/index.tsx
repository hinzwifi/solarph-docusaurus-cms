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
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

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
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guides, hardware, net metering..."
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
              {loading ? (
                <div className={styles.empty}>Searching...</div>
              ) : results.length === 0 ? (
                <div className={styles.empty}>
                  {query.trim()
                    ? `No docs found for "${query}".`
                    : 'Type to search across all published documentation.'}
                </div>
              ) : (
                results.map((item) => (
                  <Link
                    key={item.id}
                    to={slugToDocUrl(item.slug)}
                    className={styles.resultItem}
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
