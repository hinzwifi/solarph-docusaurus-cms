import React, {useMemo} from 'react';
import type {WatcherItem} from '../api/client';

interface Props {
  markdown: string;
  watchers: WatcherItem[];
}

interface ParsedEmbed {
  tag: 'LiveCounter' | 'LiveCounterGrid' | 'LiveTicker' | 'LiveCounterTable';
  id?: string;
  group?: string;
  compact?: boolean;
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
    /^<(LiveCounterTable|LiveCounterGrid|LiveCounter|LiveTicker)\s+([^>]*)\/?>(?:<\/\1>)?$/i.exec(
      unescaped,
    );
  if (!m) return null;
  const tagMap: Record<string, ParsedEmbed['tag']> = {
    livecounter: 'LiveCounter',
    livecountergrid: 'LiveCounterGrid',
    liveticker: 'LiveTicker',
    livecountertable: 'LiveCounterTable',
  };
  const tag = tagMap[m[1].toLowerCase()] || 'LiveCounter';
  const attrs = m[2] || '';
  const idMatch = /\bid=["']([^"']+)["']/i.exec(attrs);
  const grpMatch = /\bgroup=["']([^"']+)["']/i.exec(attrs);
  const compact = /\bcompact\b/i.test(attrs);
  return {
    tag,
    id: idMatch?.[1],
    group: grpMatch?.[1] || 'ph-grid-rates',
    compact,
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
          background: 'var(--surface-subtle)',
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
      <div
        style={{
          display: 'flex',
          flexFlow: 'row wrap',
          gap: '0.45rem',
          padding: '0.55rem 0.7rem',
          borderRadius: '10px',
          border: '1px solid var(--border)',
          background: 'var(--surface-subtle)',
          margin: '0.6rem 0',
        }}
      >
        {groupItems.length === 0 ? (
          <span style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
            LiveTicker (group: {embed.group}) — add watchers to see live values
          </span>
        ) : (
          groupItems.map((w) => (
            <span
              key={w.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                fontSize: '0.78rem',
              }}
            >
              <span>{w.name}</span>
              <strong className="num">{formatWatcherVal(w)}</strong>
            </span>
          ))
        )}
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
          margin: '0.65rem 0',
        }}
      >
        {groupItems.length === 0 ? (
          <span style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
            LiveCounterGrid (group: {embed.group}) — no watchers in group yet
          </span>
        ) : (
          groupItems.map((w) => (
            <div
              key={w.id}
              style={{
                flex: '1 1 160px',
                minWidth: '150px',
                padding: '0.7rem 0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                background: 'var(--surface-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.2rem',
              }}
            >
              <span style={{fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase'}}>
                {w.name}
              </span>
              <strong style={{fontSize: '1.15rem'}} className="num">
                {formatWatcherVal(w)}
              </strong>
              <span style={{fontSize: '0.72rem', color: 'var(--text-muted)'}}>
                {w.current_period || 'Latest'}
              </span>
            </div>
          ))
        )}
      </div>
    );
  }

  // LiveCounterTable
  return (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: '10px',
        padding: '0.75rem',
        margin: '0.65rem 0',
        background: 'var(--surface-subtle)',
      }}
    >
      <div style={{fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.45rem'}}>
        LiveCounterTable ({embed.group}) — {groupItems.length} provider(s)
      </div>
      {groupItems.map((w) => (
        <div
          key={w.id}
          className="rowBetween"
          style={{
            fontSize: '0.8rem',
            padding: '0.3rem 0',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <span>{w.name}</span>
          <strong className="num">{formatWatcherVal(w)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function LiveMdxPreview({markdown, watchers}: Props) {
  const blocks = useMemo(() => markdown.split(/\n/), [markdown]);

  const rendered: React.ReactNode[] = [];
  let i = 0;
  while (i < blocks.length) {
    const line = blocks[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Live Watcher MDX embed
    const embed = parseEmbedLine(trimmed);
    if (embed) {
      rendered.push(
        <WatcherEmbedPreview key={`emb-${i}`} embed={embed} watchers={watchers} />,
      );
      i += 1;
      continue;
    }

    // Code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      const lang = trimmed.slice(3).trim();
      i += 1;
      while (i < blocks.length && !blocks[i].trim().startsWith('```')) {
        codeLines.push(blocks[i]);
        i += 1;
      }
      i += 1;
      rendered.push(
        <pre
          key={`code-${i}`}
          style={{
            background: '#0f172a',
            color: '#e2e8f0',
            padding: '0.65rem 0.85rem',
            borderRadius: '8px',
            fontSize: '0.78rem',
            overflowX: 'auto',
            margin: '0.6rem 0',
          }}
        >
          {lang && (
            <div style={{fontSize: '0.68rem', opacity: 0.65, marginBottom: '0.25rem'}}>
              {lang}
            </div>
          )}
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Docusaurus Callout :::tip / :::warning / :::danger
    if (trimmed.startsWith(':::')) {
      const title = trimmed.replace(/^:::\w*\s*/, '') || 'Note';
      const inner: string[] = [];
      i += 1;
      while (i < blocks.length && blocks[i].trim() !== ':::') {
        inner.push(blocks[i]);
        i += 1;
      }
      i += 1;
      rendered.push(
        <div
          key={`call-${i}`}
          style={{
            border: '1px solid var(--border)',
            borderRadius: '8px',
            padding: '0.65rem 0.85rem',
            background: 'var(--surface-subtle)',
            margin: '0.6rem 0',
            fontSize: '0.86rem',
          }}
        >
          <strong>{title}</strong>
          <div style={{marginTop: '0.25rem'}}>{inner.join(' ')}</div>
        </div>,
      );
      continue;
    }

    // Headings H1-H6
    const hMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2];
      const sizes = ['1.55rem', '1.3rem', '1.12rem', '1rem', '0.92rem', '0.86rem'];
      rendered.push(
        <div
          key={`h-${i}`}
          style={{
            fontSize: sizes[level - 1],
            fontWeight: 700,
            margin: '0.85rem 0 0.35rem',
            lineHeight: 1.3,
          }}
        >
          {text}
        </div>,
      );
      i += 1;
      continue;
    }

    // Image ![alt](url)
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
    if (imgMatch) {
      rendered.push(
        <img
          key={`img-${i}`}
          src={imgMatch[2]}
          alt={imgMatch[1]}
          style={{
            maxWidth: '100%',
            borderRadius: '8px',
            margin: '0.5rem 0',
            border: '1px solid var(--border)',
          }}
        />,
      );
      i += 1;
      continue;
    }

    // Bullet / ordered list item
    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      rendered.push(
        <div key={`li-${i}`} style={{paddingLeft: '1rem', fontSize: '0.9rem', margin: '0.15rem 0'}}>
          • {trimmed.replace(/^([-*+]|\d+\.)\s+/, '')}
        </div>,
      );
      i += 1;
      continue;
    }

    // Standard paragraph
    rendered.push(
      <p key={`p-${i}`} style={{margin: '0.45rem 0', fontSize: '0.9rem', lineHeight: 1.6}}>
        {trimmed}
      </p>,
    );
    i += 1;
  }

  return (
    <div style={{padding: '1rem 1.15rem', overflowY: 'auto', minHeight: '360px'}}>
      {rendered.length === 0 ? (
        <span style={{color: 'var(--text-muted)', fontSize: '0.86rem'}}>
          Live preview will appear here as you write...
        </span>
      ) : (
        rendered
      )}
    </div>
  );
}
