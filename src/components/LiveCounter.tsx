import React, {useEffect, useState} from 'react';
import styles from './LiveCounter.module.css';

interface HistoryPoint {
  id: number;
  period_label: string;
  numeric_value: number;
  proof_url: string;
  notes: string;
}

interface PublicWatcher {
  id: number;
  slug: string;
  name: string;
  group_slug: string;
  display_url: string;
  prefix: string;
  suffix: string;
  decimals: number;
  current_value: number | null;
  previous_value: number | null;
  delta: number | null;
  current_period: string;
  last_checked_at: string | null;
  stats: {avg: number | null; min: number | null; max: number | null; count: number};
  history: HistoryPoint[];
}

function formatVal(w: PublicWatcher, val: number | null): string {
  if (val === null || val === undefined) return '—';
  return `${w.prefix}${val.toFixed(w.decimals)}${w.suffix}`;
}

function HistorySvgChart({watcher}: {watcher: PublicWatcher}) {
  const pts = watcher.history.slice(-12);
  if (pts.length < 2) {
    return (
      <div className={styles.emptyChart}>
        Add at least 2 billing periods to display the trend chart.
      </div>
    );
  }
  const width = 560;
  const height = 160;
  const padX = 34;
  const padY = 20;
  const vals = pts.map((p) => p.numeric_value);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV || 1;

  const coords = pts.map((p, idx) => {
    const x = padX + (idx / (pts.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((p.numeric_value - minV) / span) * (height - padY * 2);
    return {x, y, p};
  });

  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${padX},${height - padY} ${poly} ${coords[coords.length - 1].x.toFixed(1)},${height - padY}`;

  return (
    <div className={styles.chartWrap}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={styles.chartSvg}
        role="img"
        aria-label={`${watcher.name} rate history chart`}
      >
        <polygon points={area} className={styles.chartArea} />
        <polyline points={poly} className={styles.chartLine} />
        {coords.map(({x, y, p}) => (
          <g key={p.id}>
            <circle cx={x} cy={y} r="4.2" className={styles.chartDot}>
              <title>
                {p.period_label}: {formatVal(watcher, p.numeric_value)}
              </title>
            </circle>
            <text x={x} y={height - 4} textAnchor="middle" className={styles.chartLabel}>
              {p.period_label.slice(2)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function WatcherDetailPanel({watcher}: {watcher: PublicWatcher}) {
  return (
    <div className={styles.detailBox}>
      <div className={styles.statsRow}>
        <div className={styles.statPill}>
          <span>Average</span>
          <strong>{formatVal(watcher, watcher.stats.avg)}</strong>
        </div>
        <div className={styles.statPill}>
          <span>Lowest</span>
          <strong>{formatVal(watcher, watcher.stats.min)}</strong>
        </div>
        <div className={styles.statPill}>
          <span>Highest</span>
          <strong>{formatVal(watcher, watcher.stats.max)}</strong>
        </div>
      </div>

      <HistorySvgChart watcher={watcher} />

      {watcher.history.length > 0 && (
        <div className={styles.histTableWrap}>
          <table className={styles.histTable}>
            <thead>
              <tr>
                <th>Period</th>
                <th>Rate</th>
                <th>Change</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {[...watcher.history].reverse().map((h, idx, arr) => {
                const prev = arr[idx + 1];
                const diff = prev
                  ? Math.round((h.numeric_value - prev.numeric_value) * 10000) / 10000
                  : null;
                return (
                  <tr key={h.id}>
                    <td>{h.period_label}</td>
                    <td>
                      <strong>{formatVal(watcher, h.numeric_value)}</strong>
                    </td>
                    <td>
                      {diff === null ? (
                        '—'
                      ) : (
                        <span className={diff <= 0 ? styles.deltaDown : styles.deltaUp}>
                          {diff > 0 ? '+' : ''}
                          {watcher.prefix}
                          {diff.toFixed(watcher.decimals)}
                        </span>
                      )}
                    </td>
                    <td>
                      {h.proof_url ? (
                        <a href={h.proof_url} target="_blank" rel="noreferrer">
                          Verify
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function LiveCounter({
  id,
  showHistory = false,
  compact = false,
}: {
  id: string;
  showHistory?: boolean;
  compact?: boolean;
}): React.ReactElement | null {
  const [watcher, setWatcher] = useState<PublicWatcher | null>(null);
  const [expanded, setExpanded] = useState(showHistory);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/watchers?slug=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {watchers?: PublicWatcher[]} | null) => {
        if (active && d?.watchers?.[0]) setWatcher(d.watchers[0]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  if (!watcher) return null;

  if (compact) {
    return (
      <div className={styles.cubeWrap}>
        <button
          type="button"
          className={styles.cubeCard}
          onClick={() => setExpanded((v) => !v)}
          title="Click to toggle rate history"
        >
          <span className={styles.cubeName}>{watcher.name}</span>
          <span className={styles.cubeValue}>
            {formatVal(watcher, watcher.current_value)}
          </span>
          <span className={styles.cubeFooter}>
            <span>{watcher.current_period || 'Latest'}</span>
            {watcher.delta !== null && (
              <span className={watcher.delta <= 0 ? styles.deltaDown : styles.deltaUp}>
                {watcher.delta > 0 ? '▲ +' : '▼ '}
                {watcher.prefix}
                {Math.abs(watcher.delta).toFixed(watcher.decimals)}
              </span>
            )}
          </span>
        </button>
        {expanded && (
          <div className={styles.card}>
            <WatcherDetailPanel watcher={watcher} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <div className={styles.cardTop}>
        <div>
          <div className={styles.cardTitle}>{watcher.name}</div>
          <div className={styles.cardMeta}>
            {watcher.current_period || 'Latest'}
            {watcher.display_url && (
              <>
                {' · '}
                <a href={watcher.display_url} target="_blank" rel="noreferrer">
                  Official Source
                </a>
              </>
            )}
          </div>
        </div>
        <div className={styles.cardRight}>
          <div className={styles.bigValue}>{formatVal(watcher, watcher.current_value)}</div>
          {watcher.delta !== null && (
            <span className={watcher.delta <= 0 ? styles.deltaDown : styles.deltaUp}>
              {watcher.delta > 0 ? '▲ +' : '▼ '}
              {watcher.prefix}
              {Math.abs(watcher.delta).toFixed(watcher.decimals)} vs prev
            </span>
          )}
        </div>
      </div>

      {watcher.history.length > 0 && (
        <button
          type="button"
          className={styles.toggleBtn}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Hide Rate History' : `View Rate History (${watcher.history.length} periods)`}
        </button>
      )}

      {expanded && <WatcherDetailPanel watcher={watcher} />}
    </div>
  );
}

export function LiveCounterTable({
  group = 'ph-grid-rates',
  title = 'Live Provider Rates & History',
  showCalculator = true,
  unitLabel = 'kWh',
  defaultUnits = 200,
}: {
  group?: string;
  title?: string;
  showCalculator?: boolean;
  unitLabel?: string;
  defaultUnits?: number;
}): React.ReactElement {
  const [watchers, setWatchers] = useState<PublicWatcher[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [units, setUnits] = useState<number>(defaultUnits);
  const [showReq, setShowReq] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqUrl, setReqUrl] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [reqStatus, setReqStatus] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/public/watchers?group=${encodeURIComponent(group)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {watchers?: PublicWatcher[]} | null) => {
        if (active && d?.watchers) setWatchers(d.watchers);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [group]);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    setReqStatus('');
    try {
      const res = await fetch('/api/public/watchers/request', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          provider_name: reqName.trim(),
          website_url: reqUrl.trim(),
          notes: reqNotes.trim(),
        }),
      });
      const data = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok) {
        setReqStatus(data.error || 'Could not submit request.');
        return;
      }
      setReqName('');
      setReqUrl('');
      setReqNotes('');
      setReqStatus('Request submitted! An admin will review and add it.');
    } catch {
      setReqStatus('Server unavailable.');
    }
  }

  return (
    <div className={styles.tableCard}>
      <div className={styles.cardTop}>
        <strong className={styles.cardTitle}>{title}</strong>
        <button
          type="button"
          className={styles.toggleBtn}
          onClick={() => setShowReq((v) => !v)}
        >
          {showReq ? 'Close Request Form' : '+ Request a Provider'}
        </button>
      </div>

      {showReq && (
        <form className={styles.reqForm} onSubmit={(e) => void submitRequest(e)}>
          <input
            className={styles.reqInput}
            required
            placeholder="Provider Name (e.g. VECO, Davao Light, MORE Power)"
            value={reqName}
            onChange={(e) => setReqName(e.target.value)}
          />
          <input
            className={styles.reqInput}
            placeholder="Official Rates URL (optional)"
            value={reqUrl}
            onChange={(e) => setReqUrl(e.target.value)}
          />
          <input
            className={styles.reqInput}
            placeholder="Notes (optional)"
            value={reqNotes}
            onChange={(e) => setReqNotes(e.target.value)}
          />
          <button type="submit" className={styles.submitBtn}>
            Submit Request
          </button>
          {reqStatus && <small>{reqStatus}</small>}
        </form>
      )}

      {showCalculator && watchers.length > 0 && (
        <div className={styles.calcBar}>
          <label htmlFor="lc-units">
            Estimated monthly usage: <strong>{units} {unitLabel}</strong>
          </label>
          <input
            id="lc-units"
            type="range"
            min={50}
            max={1500}
            step={10}
            value={units}
            onChange={(e) => setUnits(Number(e.target.value))}
          />
          <div className={styles.presetRow}>
            {[150, 200, 300, 500].map((v) => (
              <button
                key={v}
                type="button"
                className={`${styles.presetBtn} ${units === v ? styles.presetBtnActive : ''}`}
                onClick={() => setUnits(v)}
              >
                {v} {unitLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {watchers.length === 0 ? (
        <p className={styles.emptyChart}>
          No live providers configured in group <code>{group}</code> yet.
        </p>
      ) : (
        <div className={styles.histTableWrap}>
          <table className={styles.histTable}>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Current Rate</th>
                <th>MoM Change</th>
                {showCalculator && <th>Est. {units} {unitLabel} Bill</th>}
                <th>Period</th>
                <th>History</th>
              </tr>
            </thead>
            <tbody>
              {watchers.map((w) => (
                <React.Fragment key={w.id}>
                  <tr>
                    <td>
                      <strong>{w.name}</strong>
                    </td>
                    <td>
                      <strong>{formatVal(w, w.current_value)}</strong>
                    </td>
                    <td>
                      {w.delta === null ? (
                        '—'
                      ) : (
                        <span className={w.delta <= 0 ? styles.deltaDown : styles.deltaUp}>
                          {w.delta > 0 ? '▲ +' : '▼ '}
                          {w.prefix}
                          {Math.abs(w.delta).toFixed(w.decimals)}
                        </span>
                      )}
                    </td>
                    {showCalculator && (
                      <td>
                        {w.current_value !== null
                          ? `${w.prefix}${Math.round(w.current_value * units).toLocaleString()}`
                          : '—'}
                      </td>
                    )}
                    <td>{w.current_period || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className={styles.toggleBtn}
                        onClick={() => setOpenId(openId === w.id ? null : w.id)}
                      >
                        {openId === w.id ? 'Hide' : `History (${w.history.length})`}
                      </button>
                    </td>
                  </tr>
                  {openId === w.id && (
                    <tr>
                      <td colSpan={showCalculator ? 6 : 5}>
                        <WatcherDetailPanel watcher={w} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function LiveCounterGrid({
  group = 'ph-grid-rates',
  title,
}: {
  group?: string;
  title?: string;
}): React.ReactElement {
  const [watchers, setWatchers] = useState<PublicWatcher[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/watchers?group=${encodeURIComponent(group)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {watchers?: PublicWatcher[]} | null) => {
        if (active && d?.watchers) setWatchers(d.watchers);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [group]);

  const selected = watchers.find((w) => w.id === selectedId) || null;

  return (
    <div className={styles.gridSection}>
      {title && <div className={styles.cardTitle}>{title}</div>}
      {watchers.length === 0 ? (
        <p className={styles.emptyChart}>
          No live counters in group <code>{group}</code> yet.
        </p>
      ) : (
        <div className={styles.masonryFlex}>
          {watchers.map((w) => {
            const isSelected = w.id === selectedId;
            return (
              <button
                key={w.id}
                type="button"
                className={`${styles.cubeCard} ${isSelected ? styles.cubeCardActive : ''}`}
                onClick={() => setSelectedId(isSelected ? null : w.id)}
              >
                <span className={styles.cubeName}>{w.name}</span>
                <span className={styles.cubeValue}>
                  {formatVal(w, w.current_value)}
                </span>
                <span className={styles.cubeFooter}>
                  <span>{w.current_period || 'Latest'}</span>
                  {w.delta !== null && (
                    <span className={w.delta <= 0 ? styles.deltaDown : styles.deltaUp}>
                      {w.delta > 0 ? '▲ +' : '▼ '}
                      {w.prefix}
                      {Math.abs(w.delta).toFixed(w.decimals)}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {selected && (
        <div className={styles.card}>
          <div className={styles.cardTop}>
            <strong>{selected.name} — Rate History</strong>
            <button
              type="button"
              className={styles.toggleBtn}
              onClick={() => setSelectedId(null)}
            >
              Close
            </button>
          </div>
          <WatcherDetailPanel watcher={selected} />
        </div>
      )}
    </div>
  );
}

export function LiveTicker({
  group = 'ph-grid-rates',
}: {
  group?: string;
}): React.ReactElement | null {
  const [watchers, setWatchers] = useState<PublicWatcher[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/watchers?group=${encodeURIComponent(group)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {watchers?: PublicWatcher[]} | null) => {
        if (active && d?.watchers) setWatchers(d.watchers);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [group]);

  if (watchers.length === 0) return null;

  return (
    <div className={styles.tickerStrip} role="region" aria-label="Live rates ticker">
      {watchers.map((w) => (
        <div key={w.id} className={styles.tickerPill}>
          <span className={styles.tickerName}>{w.name}</span>
          <strong className={styles.tickerVal}>{formatVal(w, w.current_value)}</strong>
          {w.delta !== null && (
            <span className={w.delta <= 0 ? styles.deltaDown : styles.deltaUp}>
              {w.delta > 0 ? '▲' : '▼'}
              {Math.abs(w.delta).toFixed(Math.min(w.decimals, 2))}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export default LiveCounter;
