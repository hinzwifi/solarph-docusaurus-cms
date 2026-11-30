import React, {useMemo, useState} from 'react';

interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
}

function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');

  // Guard against very large files by falling back to simple line comparison
  if (a.length * b.length > 250000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        if (a[i] !== undefined) out.push({type: 'same', text: a[i]});
      } else {
        if (a[i] !== undefined) out.push({type: 'remove', text: a[i]});
        if (b[i] !== undefined) out.push({type: 'add', text: b[i]});
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({length: a.length + 1}, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({type: 'same', text: a[i]});
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({type: 'remove', text: a[i]});
      i++;
    } else {
      lines.push({type: 'add', text: b[j]});
      j++;
    }
  }
  while (i < a.length) lines.push({type: 'remove', text: a[i++]});
  while (j < b.length) lines.push({type: 'add', text: b[j++]});

  return lines;
}

interface Props {
  beforeLabel: string;
  afterLabel: string;
  beforeText: string;
  afterText: string;
}

export default function DiffViewer({
  beforeLabel,
  afterLabel,
  beforeText,
  afterText,
}: Props) {
  const [mode, setMode] = useState<'side' | 'unified'>('side');
  const lines = useMemo(
    () => computeLineDiff(beforeText || '', afterText || ''),
    [beforeText, afterText],
  );

  const added = lines.filter((l) => l.type === 'add').length;
  const removed = lines.filter((l) => l.type === 'remove').length;

  const sideRows = useMemo(() => {
    const rows: {left?: DiffLine; right?: DiffLine}[] = [];
    let i = 0;
    while (i < lines.length) {
      const cur = lines[i];
      if (cur.type === 'same') {
        rows.push({left: cur, right: cur});
        i++;
      } else if (cur.type === 'remove' && lines[i + 1]?.type === 'add') {
        rows.push({left: cur, right: lines[i + 1]});
        i += 2;
      } else if (cur.type === 'remove') {
        rows.push({left: cur});
        i++;
      } else {
        rows.push({right: cur});
        i++;
      }
    }
    return rows;
  }, [lines]);

  return (
    <div className="editorPane">
      <div className="editorToolbar rowBetween">
        <span style={{fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)'}}>
          Diff: {beforeLabel} → {afterLabel}
        </span>
        <div className="toolbar" style={{gap: '0.4rem'}}>
          <span className="num" style={{fontSize: '0.78rem', fontWeight: 600}}>
            <span style={{color: 'var(--success)', marginRight: '0.5rem'}}>+{added}</span>
            <span style={{color: 'var(--danger)'}}>-{removed}</span>
          </span>
          <button
            type="button"
            className={`btn btnSm ${mode === 'side' ? 'btnPrimary' : ''}`}
            onClick={() => setMode('side')}
          >
            Side-by-Side
          </button>
          <button
            type="button"
            className={`btn btnSm ${mode === 'unified' ? 'btnPrimary' : ''}`}
            onClick={() => setMode('unified')}
          >
            Unified
          </button>
        </div>
      </div>
      {mode === 'side' ? (
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.78rem',
            maxHeight: '360px',
            overflowY: 'auto',
          }}
        >
          {sideRows.map((row, idx) => (
            <div
              key={idx}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                borderBottom: '1px solid rgba(148,163,184,0.1)',
              }}
            >
              <div
                style={{
                  padding: '0.14rem 0.55rem',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  borderRight: '1px solid var(--border)',
                  background:
                    row.left?.type === 'remove' ? 'rgba(220,38,38,0.12)' : 'transparent',
                  color: row.left?.type === 'remove' ? 'var(--danger)' : 'var(--text)',
                }}
              >
                {row.left ? `${row.left.type === 'remove' ? '- ' : '  '}${row.left.text}` : ''}
              </div>
              <div
                style={{
                  padding: '0.14rem 0.55rem',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  background:
                    row.right?.type === 'add' ? 'rgba(22,163,74,0.12)' : 'transparent',
                  color: row.right?.type === 'add' ? 'var(--success)' : 'var(--text)',
                }}
              >
                {row.right ? `${row.right.type === 'add' ? '+ ' : '  '}${row.right.text}` : ''}
              </div>
            </div>
          ))}
        </div>
      ) : (
      <div
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.8rem',
          maxHeight: '340px',
          overflowY: 'auto',
          padding: '0.4rem 0',
        }}
      >
        {lines.map((line, idx) => (
          <div
            key={idx}
            style={{
              padding: '0.08rem 0.75rem',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              background:
                line.type === 'add'
                  ? 'var(--success-soft)'
                  : line.type === 'remove'
                    ? 'var(--danger-soft)'
                    : 'transparent',
              color:
                line.type === 'add'
                  ? 'var(--success)'
                  : line.type === 'remove'
                    ? 'var(--danger)'
                    : 'var(--text-muted)',
            }}
          >
            {line.type === 'add' ? '+ ' : line.type === 'remove' ? '- ' : '  '}
            {line.text || ' '}
          </div>
        ))}
      </div>
      )}
    </div>
  );
}
