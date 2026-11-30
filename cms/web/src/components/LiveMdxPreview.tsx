import React, {useEffect, useMemo, useRef, useState} from 'react';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import {marked} from 'marked';
import type {GlossaryItem, SnippetItem, WatcherItem} from '../api/client';

interface Props {
  markdown: string;
  watchers: WatcherItem[];
  snippets?: SnippetItem[];
  glossary?: GlossaryItem[];
  scrollRef?: React.RefObject<HTMLDivElement | null>;
}

interface ParsedEmbed {
  tag:
    | 'LiveCounter'
    | 'LiveCounterGrid'
    | 'LiveTicker'
    | 'LiveCounterTable'
    | 'SolarSizer'
    | 'PaybackCalculator'
    | 'ApplianceLoadCalc';
  id?: string;
  group?: string;
  compact?: boolean;
  rate?: string;
}

type BlockSegment =
  | {type: 'markdown'; content: string}
  | {type: 'mermaid'; code: string}
  | {type: 'admonition'; kind: string; title: string; content: string}
  | {type: 'embed'; embed: ParsedEmbed};

// Lazy offline loader for /admin/vendor/mermaid.min.js (served from root node_modules)
declare global {
  interface Window {
    mermaid?: {
      initialize: (cfg: Record<string, unknown>) => void;
      render: (id: string, text: string) => Promise<{svg: string}>;
    };
  }
}

let mermaidLoaderPromise: Promise<typeof window.mermaid | null> | null = null;
function loadMermaid(): Promise<typeof window.mermaid | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.mermaid) return Promise.resolve(window.mermaid);
  if (!mermaidLoaderPromise) {
    mermaidLoaderPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '/admin/vendor/mermaid.min.js';
      s.async = true;
      s.onload = () => resolve(window.mermaid || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
  }
  return mermaidLoaderPromise;
}

function MermaidPreviewBlock({code}: {code: string}) {
  const [svg, setSvg] = useState<string>('');
  const [err, setErr] = useState<string>('');
  const idRef = useRef(`mmd-${Math.random().toString(36).slice(2, 9)}`);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const mmd = await loadMermaid();
      if (cancelled) return;
      if (!mmd) {
        setErr('Mermaid renderer unavailable.');
        return;
      }
      let renderId = '';
      try {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        mmd.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          theme: isDark ? 'dark' : 'default',
        });
        renderId = `${idRef.current}-${Date.now()}`;
        const out = await mmd.render(renderId, code.trim());
        if (!cancelled) {
          setSvg(out.svg);
          setErr('');
        }
      } catch (e) {
        // Mermaid v12 can inject an error div into document.body; remove it immediately
        if (renderId) {
          document.getElementById(`d${renderId}`)?.remove();
          document.getElementById(renderId)?.remove();
        }
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : 'Mermaid syntax error');
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code]);

  if (err) {
    return (
      <div
        style={{
          margin: '0.75rem 0',
          padding: '0.75rem',
          borderRadius: 10,
          border: '1px dashed var(--warning, #d97706)',
          background: 'var(--bg-muted)',
          fontSize: '0.8rem',
        }}
      >
        <strong style={{color: 'var(--warning, #d97706)'}}>Mermaid Diagram Syntax:</strong>{' '}
        <span>{err}</span>
        <pre style={{marginTop: '0.45rem', fontSize: '0.75rem', overflowX: 'auto'}}>{code}</pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div
        style={{
          margin: '0.75rem 0',
          padding: '1rem',
          borderRadius: 10,
          border: '1px solid var(--border)',
          background: 'var(--bg-muted)',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          textAlign: 'center',
        }}
      >
        Rendering Mermaid diagram...
      </div>
    );
  }

  return (
    <div
      style={{
        margin: '0.85rem 0',
        padding: '0.85rem',
        borderRadius: 10,
        border: '1px solid var(--border)',
        background: 'var(--bg-elevated)',
        overflowX: 'auto',
        textAlign: 'center',
      }}
      dangerouslySetInnerHTML={{__html: svg}}
    />
  );
}

function parseEmbedLine(line: string): ParsedEmbed | null {
  const unescaped = line
    .trim()
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\\</g, '<')
    .replace(/\\>/g, '>');
  const m =
    /^<(LiveCounterTable|LiveCounterGrid|LiveCounter|LiveTicker|SolarSizer|PaybackCalculator|ApplianceLoadCalc)\b([^>]*)\/?>(?:<\/\1>)?$/i.exec(
      unescaped,
    );
  if (!m) return null;
  const tagMap: Record<string, ParsedEmbed['tag']> = {
    livecounter: 'LiveCounter',
    livecountergrid: 'LiveCounterGrid',
    liveticker: 'LiveTicker',
    livecountertable: 'LiveCounterTable',
    solarsizer: 'SolarSizer',
    paybackcalculator: 'PaybackCalculator',
    applianceloadcalc: 'ApplianceLoadCalc',
  };
  const tag = tagMap[m[1].toLowerCase()] || 'LiveCounter';
  const attrs = m[2] || '';
  const idMatch = /\bid=["']([^"']+)["']/i.exec(attrs);
  const grpMatch = /\bgroup=["']([^"']+)["']/i.exec(attrs);
  const rateMatch = /\bwatcherId=["']([^"']+)["']/i.exec(attrs);
  const compact = /\bcompact\b/i.test(attrs);
  return {
    tag,
    id: idMatch?.[1],
    group: grpMatch?.[1] || 'ph-grid-rates',
    compact,
    rate: rateMatch?.[1],
  };
}

function formatWatcherVal(w: WatcherItem): string {
  if (w.current_value === null || w.current_value === undefined) return '—';
  return `${w.prefix}${w.current_value.toFixed(w.decimals)}${w.suffix}`;
}

function WatcherEmbedPreview({
  embed,
  watchers,
}: {
  embed: ParsedEmbed;
  watchers: WatcherItem[];
}) {
  if (
    embed.tag === 'SolarSizer' ||
    embed.tag === 'PaybackCalculator' ||
    embed.tag === 'ApplianceLoadCalc'
  ) {
    const matched = watchers.find((x) => x.slug === (embed.rate || embed.id)) || watchers[0];
    const rateLabel = matched ? `${matched.name} (${formatWatcherVal(matched)})` : 'Live kWh Rate';
    return (
      <div
        style={{
          margin: '0.85rem 0',
          padding: '0.95rem 1.05rem',
          borderRadius: 12,
          border: '1px solid var(--accent)',
          background: 'var(--bg-muted)',
        }}
      >
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6}}>
          <strong style={{fontSize: '0.92rem'}}>Interactive Widget: &lt;{embed.tag} /&gt;</strong>
          <span className="badge badgePublished">{rateLabel}</span>
        </div>
        <div style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
          Renders an interactive calculator on your live Docusaurus site synced with your Live Watchers rates.
        </div>
      </div>
    );
  }

  if (embed.tag === 'LiveCounter') {
    const w = watchers.find((x) => x.slug === embed.id);
    if (!w) {
      return (
        <div
          style={{
            padding: '0.65rem 0.85rem',
            borderRadius: '8px',
            border: '1px dashed var(--border)',
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            margin: '0.6rem 0',
          }}
        >
          LiveCounter (<code>{embed.id}</code>) — watcher not found yet
        </div>
      );
    }
    const delta =
      w.current_value !== null && w.previous_value !== null
        ? w.current_value - w.previous_value
        : null;
    return (
      <div
        style={{
          display: 'inline-flex',
          flexDirection: 'column',
          gap: '0.25rem',
          padding: '0.75rem 0.95rem',
          borderRadius: '10px',
          border: '1px solid var(--border)',
          background: 'var(--bg-muted)',
          minWidth: embed.compact ? '170px' : '260px',
          margin: '0.6rem 0',
        }}
      >
        <span style={{fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase'}}>
          {w.name}
        </span>
        <strong style={{fontSize: '1.25rem'}} className="num">
          {formatWatcherVal(w)}
        </strong>
        <span style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>
          {w.current_period || 'Latest'}
          {delta !== null && ` · ${delta > 0 ? '▲ +' : '▼ '}${w.prefix}${Math.abs(delta).toFixed(w.decimals)}`}
        </span>
      </div>
    );
  }

  const groupItems = watchers.filter(
    (w) => !embed.group || w.group_slug === embed.group,
  );

  if (embed.tag === 'LiveTicker') {
    return (
      <div style={{display: 'flex', flexFlow: 'row wrap', gap: '0.45rem', margin: '0.7rem 0'}}>
        {(groupItems.length ? groupItems : watchers.slice(0, 4)).map((w) => (
          <span
            key={w.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.32rem 0.65rem',
              borderRadius: '999px',
              border: '1px solid var(--border)',
              background: 'var(--bg-muted)',
              fontSize: '0.78rem',
            }}
          >
            <strong>{w.name}</strong>
            <span className="num">{formatWatcherVal(w)}</span>
          </span>
        ))}
      </div>
    );
  }

  if (embed.tag === 'LiveCounterGrid') {
    return (
      <div
        style={{
          display: 'flex',
          flexFlow: 'row wrap',
          gap: '0.65rem',
          margin: '0.75rem 0',
        }}
      >
        {(groupItems.length ? groupItems : watchers.slice(0, 6)).map((w) => (
          <div
            key={w.id}
            style={{
              flex: '1 1 165px',
              padding: '0.7rem 0.85rem',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'var(--bg-muted)',
            }}
          >
            <div style={{fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)'}}>
              {w.name}
            </div>
            <div style={{fontSize: '1.15rem', fontWeight: 800, marginTop: 2}} className="num">
              {formatWatcherVal(w)}
            </div>
            <div style={{fontSize: '0.72rem', color: 'var(--text-muted)'}}>
              {w.current_period || 'Latest'}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={{margin: '0.75rem 0', overflowX: 'auto'}}>
      <table className="table">
        <thead>
          <tr>
            <th>Provider</th>
            <th>Latest Rate</th>
            <th>Period</th>
          </tr>
        </thead>
        <tbody>
          {(groupItems.length ? groupItems : watchers.slice(0, 6)).map((w) => (
            <tr key={w.id}>
              <td><strong>{w.name}</strong></td>
              <td className="num">{formatWatcherVal(w)}</td>
              <td>{w.current_period || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Collapse blank lines that Tiptap's markdown serializer sometimes inserts between GFM table rows
 * so `marked` renders them as a real HTML <table> instead of separate paragraphs.
 */
function normalizeMarkdownTables(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const prev = out[out.length - 1] ?? '';
    const next = lines[i + 1] ?? '';
    if (
      cur.trim() === '' &&
      prev.trim().startsWith('|') &&
      prev.trim().endsWith('|') &&
      next.trim().startsWith('|') &&
      next.trim().endsWith('|')
    ) {
      continue;
    }
    out.push(cur);
  }
  return out.join('\n');
}

function parseIntoSegments(
  rawMd: string,
  snippets: SnippetItem[],
  glossary: GlossaryItem[],
): BlockSegment[] {
  // Expand {{snippet:slug}} inline for live preview (#4)
  let md = rawMd;
  if (snippets.length > 0 && md.includes('{{snippet:')) {
    const map = new Map(snippets.map((s) => [s.slug.toLowerCase(), s.content_mdx]));
    md = md.replace(/\{\{\s*snippet:([a-z0-9-_]+)\s*\}\}/gi, (match, slug: string) => {
      return map.get(slug.toLowerCase()) ?? match;
    });
  }

  // Render <GlossaryTerm term="X" /> as styled <abbr> tooltip (#9)
  if (md.includes('GlossaryTerm')) {
    const gMap = new Map(glossary.map((g) => [g.term.toLowerCase(), g.definition]));
    md = md.replace(
      /<GlossaryTerm\s+term=["']([^"']+)["']\s*\/?>/gi,
      (_m, term: string) => {
        const def = gMap.get(term.toLowerCase()) || 'Technical term';
        return `<abbr title="${def.replace(/"/g, '&quot;')}" style="text-decoration:underline dotted;cursor:help;font-weight:600">${term}</abbr>`;
      },
    );
  }

  md = normalizeMarkdownTables(md);
  const lines = md.split(/\r?\n/);
  const segments: BlockSegment[] = [];
  let mdBuf: string[] = [];

  const flushMd = () => {
    const text = mdBuf.join('\n').trim();
    if (text) segments.push({type: 'markdown', content: text});
    mdBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Fenced Mermaid block ```mermaid ... ```
    if (/^```\s*mermaid\b/i.test(trimmed)) {
      flushMd();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      segments.push({type: 'mermaid', code: codeLines.join('\n')});
      continue;
    }

    // 2. Docusaurus Admonition / Callout :::tip Title ... :::
    const admMatch = /^:::(tip|info|note|warning|danger|caution)(?:\s+(.*))?$/i.exec(trimmed);
    if (admMatch) {
      flushMd();
      const kind = admMatch[1].toLowerCase();
      const title = (admMatch[2] || kind).trim();
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        bodyLines.push(lines[i]);
        i++;
      }
      i++; // skip closing :::
      segments.push({type: 'admonition', kind, title, content: bodyLines.join('\n').trim()});
      continue;
    }

    // 3. Live Watcher or Interactive Calculator embed line
    const embed = parseEmbedLine(line);
    if (embed) {
      flushMd();
      segments.push({type: 'embed', embed});
      i++;
      continue;
    }

    mdBuf.push(line);
    i++;
  }
  flushMd();
  return segments;
}

function renderMarkdownHtml(md: string): string {
  const rawHtml = marked.parse(md, {gfm: true, breaks: false}) as string;
  // Highlight fenced code blocks via highlight.js
  const withHighlight = rawHtml.replace(
    /<pre><code class="language-([a-z0-9_-]+)">([\s\S]*?)<\/code><\/pre>/gi,
    (_m, lang: string, code: string) => {
      const decoded = code
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"');
      try {
        const highlighted = hljs.getLanguage(lang)
          ? hljs.highlight(decoded, {language: lang}).value
          : hljs.highlightAuto(decoded).value;
        return `<pre class="dokuCodeBlock"><code class="hljs language-${lang}">${highlighted}</code></pre>`;
      } catch {
        return `<pre class="dokuCodeBlock"><code>${code}</code></pre>`;
      }
    },
  );
  return DOMPurify.sanitize(withHighlight, {
    ADD_ATTR: ['title', 'style', 'target', 'rel'],
  });
}

const ADMONITION_COLORS: Record<string, {bg: string; border: string; label: string}> = {
  tip: {bg: 'rgba(22, 163, 74, 0.1)', border: '#16a34a', label: 'TIP'},
  info: {bg: 'rgba(14, 165, 233, 0.1)', border: '#0284c7', label: 'INFO'},
  note: {bg: 'rgba(100, 116, 139, 0.12)', border: '#64748b', label: 'NOTE'},
  warning: {bg: 'rgba(234, 179, 8, 0.14)', border: '#ca8a04', label: 'WARNING'},
  caution: {bg: 'rgba(234, 179, 8, 0.14)', border: '#ca8a04', label: 'CAUTION'},
  danger: {bg: 'rgba(220, 38, 38, 0.1)', border: '#dc2626', label: 'DANGER'},
};

export default function LiveMdxPreview({
  markdown,
  watchers,
  snippets = [],
  glossary = [],
  scrollRef,
}: Props) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const segments = useMemo(
    () => parseIntoSegments(markdown, snippets, glossary),
    [markdown, snippets, glossary],
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid var(--border)',
        borderRadius: '10px',
        background: 'var(--bg-elevated)',
        overflow: 'hidden',
        minHeight: 420,
        maxHeight: 680,
      }}
    >
      <div
        className="rowBetween"
        style={{
          padding: '0.45rem 0.75rem',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-muted)',
          fontSize: '0.78rem',
        }}
      >
        <strong>Live Docusaurus Preview</strong>
        <div className="toolbar" style={{gap: '0.3rem'}}>
          <button
            type="button"
            className={`btn btnSm ${viewport === 'desktop' ? 'btnPrimary' : ''}`}
            onClick={() => setViewport('desktop')}
          >
            Desktop
          </button>
          <button
            type="button"
            className={`btn btnSm ${viewport === 'mobile' ? 'btnPrimary' : ''}`}
            onClick={() => setViewport('mobile')}
          >
            Mobile (390px)
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1rem',
          display: 'flex',
          justifyContent: viewport === 'mobile' ? 'center' : 'stretch',
          background: viewport === 'mobile' ? 'var(--bg-muted)' : 'var(--bg-elevated)',
        }}
      >
        <article
          className="dokuLivePreview"
          style={{
            width: viewport === 'mobile' ? '390px' : '100%',
            maxWidth: viewport === 'mobile' ? '390px' : '100%',
            background: 'var(--bg-elevated)',
            padding: viewport === 'mobile' ? '1rem' : '0.1rem 0.25rem',
            borderRadius: viewport === 'mobile' ? 14 : 0,
            border: viewport === 'mobile' ? '1px solid var(--border)' : 'none',
            lineHeight: 1.65,
            fontSize: '0.94rem',
          }}
        >
          <style>{`
            .dokuLivePreview h1 { font-size: 1.75rem; margin: 0.4rem 0 0.75rem; font-weight: 800; line-height: 1.25; }
            .dokuLivePreview h2 { font-size: 1.35rem; margin: 1.35rem 0 0.6rem; font-weight: 700; border-bottom: 1px solid var(--border); padding-bottom: 0.25rem; }
            .dokuLivePreview h3 { font-size: 1.12rem; margin: 1.1rem 0 0.45rem; font-weight: 700; }
            .dokuLivePreview p { margin: 0.55rem 0; }
            .dokuLivePreview code { background: var(--bg-muted); padding: 0.12rem 0.36rem; border-radius: 5px; font-size: 0.85em; }
            .dokuLivePreview pre { background: #0f172a; color: #e2e8f0; padding: 0.85rem 1rem; border-radius: 10px; overflow-x: auto; margin: 0.75rem 0; }
            .dokuLivePreview pre code { background: transparent; padding: 0; color: inherit; }
            .dokuLivePreview table { width: 100%; border-collapse: collapse; margin: 0.85rem 0; font-size: 0.86rem; display: block; overflow-x: auto; }
            .dokuLivePreview th, .dokuLivePreview td { border: 1px solid var(--border); padding: 0.5rem 0.7rem; text-align: left; }
            .dokuLivePreview th { background: var(--bg-muted); font-weight: 700; }
            .dokuLivePreview tr:nth-child(even) td { background: rgba(148, 163, 184, 0.06); }
            .dokuLivePreview blockquote { margin: 0.75rem 0; padding: 0.55rem 0.9rem; border: 1px solid var(--border); background: var(--bg-muted); border-radius: 8px; }
            .dokuLivePreview img { max-width: 100%; border-radius: 8px; }
            .dokuLivePreview ul, .dokuLivePreview ol { padding-left: 1.4rem; margin: 0.55rem 0; }
          `}</style>
          {segments.length === 0 ? (
            <p style={{color: 'var(--text-muted)', fontSize: '0.88rem'}}>
              Start typing on the left to see your live Docusaurus preview (tables, Mermaid diagrams, callouts, code blocks, and live rate widgets).
            </p>
          ) : (
            segments.map((seg, idx) => {
              if (seg.type === 'mermaid') {
                return <MermaidPreviewBlock key={idx} code={seg.code} />;
              }
              if (seg.type === 'embed') {
                return <WatcherEmbedPreview key={idx} embed={seg.embed} watchers={watchers} />;
              }
              if (seg.type === 'admonition') {
                const style = ADMONITION_COLORS[seg.kind] || ADMONITION_COLORS.note;
                return (
                  <div
                    key={idx}
                    style={{
                      margin: '0.85rem 0',
                      padding: '0.75rem 0.95rem',
                      borderRadius: 10,
                      border: `1px solid ${style.border}`,
                      background: style.bg,
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                        color: style.border,
                        marginBottom: 4,
                        textTransform: 'uppercase',
                      }}
                    >
                      {seg.title || style.label}
                    </div>
                    <div
                      dangerouslySetInnerHTML={{__html: renderMarkdownHtml(seg.content)}}
                    />
                  </div>
                );
              }
              return (
                <div
                  key={idx}
                  dangerouslySetInnerHTML={{__html: renderMarkdownHtml(seg.content)}}
                />
              );
            })
          )}
        </article>
      </div>
    </div>
  );
}
