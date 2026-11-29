import React, {useEffect, useState} from 'react';
import {
  Check,
  Copy,
  Edit3,
  History,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  type WatcherHistoryItem,
  type WatcherItem,
  type WatcherRequestItem,
  type WatcherReviewItem,
} from '../api/client';

const PRESETS = {
  iligan: {
    name: 'Iligan Light (ILPI)',
    slug: 'iligan-light',
    group_slug: 'ph-grid-rates',
    source_url: 'https://api.iliganlight.com/api/v1/ilpi/bantaybill/rates/',
    display_url: 'https://iliganlight.com/about-bill?tab=bantay',
    extractor_type: 'json_path' as const,
    value_selector: '0.rate_per_kwh',
    fallback_selector: '',
    period_selector: '',
    prefix: '₱',
    suffix: '/kWh',
    decimals: 4,
    min_value: '5',
    max_value: '35',
    require_review: false,
  },
  meralco: {
    name: 'Meralco Residential',
    slug: 'meralco',
    group_slug: 'ph-grid-rates',
    source_url: 'https://www.meralco.com.ph/',
    display_url: 'https://www.meralco.com.ph/',
    extractor_type: 'html_regex' as const,
    value_selector: 'Residential Rate[\\s\\S]{0,800}?data-count-value="([0-9]+\\.[0-9]+)"',
    fallback_selector: '([0-9]+\\.[0-9]+)\\s*pesos per kilowatt-hour',
    period_selector: '(January|February|March|April|May|June|July|August|September|October|November|December)\\s+(20\\d{2})',
    prefix: '₱',
    suffix: '/kWh',
    decimals: 4,
    min_value: '5',
    max_value: '35',
    require_review: false,
  },
  laneco: {
    name: 'LANECO Residential',
    slug: 'laneco',
    group_slug: 'ph-grid-rates',
    source_url: 'https://laneco.co/elementor-1462/',
    display_url: 'https://laneco.co/elementor-1462/',
    extractor_type: 'html_image_ocr' as const,
    value_selector: '(?:residential|total)[\\s\\S]{0,100}?([0-9]{1,2}\\.[0-9]{2,4})',
    fallback_selector: '\\b([0-9]{1,2}\\.[0-9]{4})\\b',
    period_selector: '',
    prefix: '₱',
    suffix: '/kWh',
    decimals: 4,
    min_value: '5',
    max_value: '35',
    require_review: true,
  },
  zaneco: {
    name: 'ZANECO Residential',
    slug: 'zaneco',
    group_slug: 'ph-grid-rates',
    source_url: 'https://zaneco.ph/category/rates/power-rate-update/',
    display_url: 'https://zaneco.ph/category/rates/power-rate-update/',
    extractor_type: 'html_image_ocr' as const,
    value_selector: '(?:residential|total)[\\s\\S]{0,100}?([0-9]{1,2}\\.[0-9]{2,4})',
    fallback_selector: '\\b([0-9]{1,2}\\.[0-9]{4})\\b',
    period_selector: '',
    prefix: '₱',
    suffix: '/kWh',
    decimals: 4,
    min_value: '5',
    max_value: '35',
    require_review: true,
  },
};

export default function WatchersPage() {
  const [subTab, setSubTab] = useState<'watchers' | 'reviews' | 'requests'>('watchers');
  const [watchers, setWatchers] = useState<WatcherItem[]>([]);
  const [reviews, setReviews] = useState<WatcherReviewItem[]>([]);
  const [requests, setRequests] = useState<WatcherRequestItem[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pollingId, setPollingId] = useState<number | null>(null);

  // Watcher form
  const [editId, setEditId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [groupSlug, setGroupSlug] = useState('ph-grid-rates');
  const [sourceUrl, setSourceUrl] = useState('');
  const [displayUrl, setDisplayUrl] = useState('');
  const [extractorType, setExtractorType] =
    useState<WatcherItem['extractor_type']>('json_path');
  const [valueSelector, setValueSelector] = useState('');
  const [fallbackSelector, setFallbackSelector] = useState('');
  const [periodSelector, setPeriodSelector] = useState('');
  const [prefix, setPrefix] = useState('₱');
  const [suffix, setSuffix] = useState('/kWh');
  const [decimals, setDecimals] = useState(4);
  const [minVal, setMinVal] = useState('5');
  const [maxVal, setMaxVal] = useState('35');
  const [requireReview, setRequireReview] = useState(false);

  // History modal/panel
  const [histWatcher, setHistWatcher] = useState<WatcherItem | null>(null);
  const [histItems, setHistItems] = useState<WatcherHistoryItem[]>([]);
  const [newPeriod, setNewPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [newVal, setNewVal] = useState('');
  const [newProof, setNewProof] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrRaw, setOcrRaw] = useState('');

  // Editable review state per review ID
  const [reviewEdits, setReviewEdits] = useState<
    Record<number, {value: string; period: string; notes: string}>
  >({});

  async function loadAll() {
    try {
      const [wRes, rRes, qRes] = await Promise.all([
        api.listWatchers(),
        api.listWatcherReviews(),
        api.listWatcherRequests(),
      ]);
      setWatchers(wRes.watchers);
      setReviews(rRes.reviews);
      setRequests(qRes.requests);
      const editMap: Record<number, {value: string; period: string; notes: string}> = {};
      for (const rev of rRes.reviews) {
        editMap[rev.id] = {
          value: rev.candidate_value !== null ? String(rev.candidate_value) : '',
          period: rev.candidate_period || new Date().toISOString().slice(0, 7),
          notes: '',
        };
      }
      setReviewEdits(editMap);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load watchers.');
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function resetForm() {
    setEditId(null);
    setName('');
    setSlug('');
    setGroupSlug('ph-grid-rates');
    setSourceUrl('');
    setDisplayUrl('');
    setExtractorType('json_path');
    setValueSelector('');
    setFallbackSelector('');
    setPeriodSelector('');
    setPrefix('₱');
    setSuffix('/kWh');
    setDecimals(4);
    setMinVal('5');
    setMaxVal('35');
    setRequireReview(false);
  }

  function applyPreset(key: keyof typeof PRESETS) {
    const p = PRESETS[key];
    setEditId(null);
    setName(p.name);
    setSlug(p.slug);
    setGroupSlug(p.group_slug);
    setSourceUrl(p.source_url);
    setDisplayUrl(p.display_url);
    setExtractorType(p.extractor_type);
    setValueSelector(p.value_selector);
    setFallbackSelector(p.fallback_selector);
    setPeriodSelector(p.period_selector);
    setPrefix(p.prefix);
    setSuffix(p.suffix);
    setDecimals(p.decimals);
    setMinVal(p.min_value);
    setMaxVal(p.max_value);
    setRequireReview(p.require_review);
  }

  async function openHistory(w: WatcherItem) {
    setHistWatcher(w);
    setOcrRaw('');
    const res = await api.listWatcherHistory(w.id);
    setHistItems(res.history);
  }

  async function handleSaveWatcher(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');
    const payload = {
      name: name.trim(),
      slug: slug.trim(),
      group_slug: groupSlug.trim() || 'default',
      source_url: sourceUrl.trim(),
      display_url: displayUrl.trim(),
      extractor_type: extractorType,
      value_selector: valueSelector.trim(),
      fallback_selector: fallbackSelector.trim(),
      period_selector: periodSelector.trim(),
      prefix,
      suffix,
      decimals: Number(decimals) || 2,
      min_value: minVal.trim() !== '' ? Number(minVal) : null,
      max_value: maxVal.trim() !== '' ? Number(maxVal) : null,
      require_review: requireReview,
    };
    try {
      if (editId) {
        await api.updateWatcher(editId, payload);
        setMsg('Watcher updated.');
      } else {
        await api.createWatcher(payload);
        setMsg('Watcher created.');
      }
      resetForm();
      await loadAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to save watcher.');
    }
  }

  return (
    <div className="stack">
      {err && <div className="alertError">{err}</div>}
      {msg && <div className="alertSuccess">{msg}</div>}

      <div className="panel toolbar" role="tablist" style={{gap: '0.5rem'}}>
        <button
          type="button"
          className={`btn btnSm ${subTab === 'watchers' ? 'btnPrimary' : ''}`}
          onClick={() => setSubTab('watchers')}
        >
          <Radio size={14} /> Watchers &amp; History ({watchers.length})
        </button>
        <button
          type="button"
          className={`btn btnSm ${subTab === 'reviews' ? 'btnPrimary' : ''}`}
          onClick={() => setSubTab('reviews')}
        >
          Double-Check Queue{' '}
          {reviews.length > 0 && (
            <span className="badge badgePending num">{reviews.length}</span>
          )}
        </button>
        <button
          type="button"
          className={`btn btnSm ${subTab === 'requests' ? 'btnPrimary' : ''}`}
          onClick={() => setSubTab('requests')}
        >
          Community Requests{' '}
          {requests.filter((r) => r.status === 'pending').length > 0 && (
            <span className="badge badgePending num">
              {requests.filter((r) => r.status === 'pending').length}
            </span>
          )}
        </button>
      </div>

      {subTab === 'watchers' && (
        <>
          <form className="panel stack" onSubmit={(e) => void handleSaveWatcher(e)}>
            <div className="rowBetween">
              <strong>{editId ? 'Edit Live Watcher' : 'Add Live Watcher / Counter'}</strong>
              <div className="toolbar">
                <select
                  className="select"
                  style={{width: 'auto', fontSize: '0.8rem'}}
                  defaultValue=""
                  onChange={(e) => {
                    const k = e.target.value as keyof typeof PRESETS | '';
                    e.target.value = '';
                    if (k) applyPreset(k);
                  }}
                >
                  <option value="">Load Starter Preset...</option>
                  <option value="iligan">Iligan Light (JSON API)</option>
                  <option value="meralco">Meralco (Drupal HTML Regex)</option>
                  <option value="laneco">LANECO (1-Step Image OCR + Double-Check)</option>
                  <option value="zaneco">ZANECO (2-Step Archive + Image OCR + Double-Check)</option>
                </select>
                {editId && (
                  <button type="button" className="btn btnSm" onClick={resetForm}>
                    <X size={13} /> Cancel
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                gap: '0.7rem',
              }}
            >
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-name">Display Name</label>
                <input
                  id="w-name"
                  className="input"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editId) {
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-+|-+$/g, ''),
                      );
                    }
                  }}
                  placeholder="Iligan Light (ILPI)"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-slug">Embed Slug</label>
                <input
                  id="w-slug"
                  className="input"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="iligan-light"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-grp">Group Tag</label>
                <input
                  id="w-grp"
                  className="input"
                  value={groupSlug}
                  onChange={(e) => setGroupSlug(e.target.value)}
                  placeholder="ph-grid-rates"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-ext">Extractor Mode</label>
                <select
                  id="w-ext"
                  className="select"
                  value={extractorType}
                  onChange={(e) => {
                    const next = e.target.value as WatcherItem['extractor_type'];
                    setExtractorType(next);
                    if (next === 'html_image_ocr') setRequireReview(true);
                  }}
                >
                  <option value="json_path">JSON API Path (Auto-Backfill)</option>
                  <option value="html_regex">HTML Regex (Server-Rendered)</option>
                  <option value="html_image_ocr">HTML Image Link + Tesseract OCR</option>
                  <option value="manual">Manual / Screenshot Entry</option>
                </select>
              </div>
              <div className="fieldGroup" style={{gridColumn: 'span 2'}}>
                <label className="fieldLabel" htmlFor="w-url">Source URL (API or Webpage)</label>
                <input
                  id="w-url"
                  className="input"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://api.iliganlight.com/api/v1/ilpi/bantaybill/rates/"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-val">Primary Selector / Regex</label>
                <input
                  id="w-val"
                  className="input"
                  value={valueSelector}
                  onChange={(e) => setValueSelector(e.target.value)}
                  placeholder="0.rate_per_kwh or regex"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-fb">Fallback Regex (optional)</label>
                <input
                  id="w-fb"
                  className="input"
                  value={fallbackSelector}
                  onChange={(e) => setFallbackSelector(e.target.value)}
                  placeholder="Optional backup regex"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-pre">Prefix / Suffix</label>
                <div className="toolbar" style={{gap: '0.4rem'}}>
                  <input
                    id="w-pre"
                    className="input"
                    style={{width: '64px'}}
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="₱"
                  />
                  <input
                    className="input"
                    value={suffix}
                    onChange={(e) => setSuffix(e.target.value)}
                    placeholder="/kWh"
                  />
                </div>
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="w-min">Sanity Min / Max Guard</label>
                <div className="toolbar" style={{gap: '0.4rem'}}>
                  <input
                    id="w-min"
                    type="number"
                    step="any"
                    className="input"
                    value={minVal}
                    onChange={(e) => setMinVal(e.target.value)}
                    placeholder="Min"
                  />
                  <input
                    type="number"
                    step="any"
                    className="input"
                    value={maxVal}
                    onChange={(e) => setMaxVal(e.target.value)}
                    placeholder="Max"
                  />
                </div>
              </div>
            </div>

            <div className="rowBetween">
              <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: 600}}>
                <input
                  type="checkbox"
                  checked={requireReview}
                  onChange={(e) => setRequireReview(e.target.checked)}
                />
                Require Admin Double-Check before publishing new readings (recommended for OCR)
              </label>
              <button type="submit" className="btn btnPrimary btnSm">
                {editId ? <Save size={14} /> : <Plus size={14} />}
                {editId ? 'Save Changes' : 'Create Watcher'}
              </button>
            </div>
          </form>

          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Watcher</th>
                  <th>Mode</th>
                  <th>Current Value</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {watchers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{textAlign: 'center', color: 'var(--text-muted)'}}>
                      No watchers yet. Load a preset or create one above!
                    </td>
                  </tr>
                ) : (
                  watchers.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <strong>{w.name}</strong>
                        <div style={{fontSize: '0.76rem', color: 'var(--text-muted)'}}>
                          slug: <code>{w.slug}</code> · group: <code>{w.group_slug}</code> ·{' '}
                          {w.history_count ?? 0} history pts
                        </div>
                      </td>
                      <td>
                        <span className="badge badgeDraft">{w.extractor_type}</span>
                      </td>
                      <td className="num">
                        {w.current_value !== null ? (
                          <strong>
                            {w.prefix}
                            {w.current_value.toFixed(w.decimals)}
                            {w.suffix}
                          </strong>
                        ) : (
                          '—'
                        )}
                        {w.current_period && (
                          <div style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>
                            {w.current_period}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            w.status === 'active'
                              ? 'badgePublished'
                              : w.status === 'needs_attention'
                                ? 'badgeRejected'
                                : 'badgeDraft'
                          }`}
                        >
                          {w.status}
                        </span>
                        {w.last_error && (
                          <div style={{fontSize: '0.72rem', color: 'var(--danger)', maxWidth: '200px'}}>
                            {w.last_error.slice(0, 80)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="toolbar">
                          {w.extractor_type !== 'manual' && (
                            <button
                              type="button"
                              className="btn btnSm"
                              disabled={pollingId === w.id}
                              title="Poll Now"
                              onClick={async () => {
                                setPollingId(w.id);
                                setErr('');
                                setMsg('');
                                try {
                                  const res = await api.pollWatcherNow(w.id);
                                  setMsg(`${w.name}: ${res.detail}`);
                                  await loadAll();
                                } catch (e) {
                                  setErr(e instanceof Error ? e.message : 'Poll failed.');
                                  await loadAll();
                                } finally {
                                  setPollingId(null);
                                }
                              }}
                            >
                              <RefreshCw size={13} /> {pollingId === w.id ? '...' : 'Poll'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btnSm"
                            title="History & Manual/OCR Entry"
                            onClick={() => void openHistory(w)}
                          >
                            <History size={13} /> History
                          </button>
                          <button
                            type="button"
                            className="btn btnSm"
                            title="Copy MDX Embed Tag"
                            onClick={() => {
                              void navigator.clipboard?.writeText(
                                `<LiveCounter id="${w.slug}" showHistory />`,
                              );
                              setMsg(`Copied MDX embed for "${w.name}".`);
                            }}
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btnSm"
                            onClick={() => {
                              setEditId(w.id);
                              setName(w.name);
                              setSlug(w.slug);
                              setGroupSlug(w.group_slug);
                              setSourceUrl(w.source_url);
                              setDisplayUrl(w.display_url);
                              setExtractorType(w.extractor_type);
                              setValueSelector(w.value_selector);
                              setFallbackSelector(w.fallback_selector);
                              setPeriodSelector(w.period_selector);
                              setPrefix(w.prefix);
                              setSuffix(w.suffix);
                              setDecimals(w.decimals);
                              setMinVal(w.min_value !== null ? String(w.min_value) : '');
                              setMaxVal(w.max_value !== null ? String(w.max_value) : '');
                              setRequireReview(Boolean(w.require_review));
                            }}
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btnDanger btnSm"
                            onClick={async () => {
                              if (!window.confirm(`Delete watcher "${w.name}" and its history?`)) return;
                              await api.deleteWatcher(w.id);
                              await loadAll();
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {histWatcher && (
            <div className="panel stack">
              <div className="rowBetween">
                <strong>
                  History &amp; OCR Log: {histWatcher.name} ({histItems.length} periods)
                </strong>
                <button
                  type="button"
                  className="btn btnSm"
                  onClick={() => setHistWatcher(null)}
                >
                  <X size={13} /> Close
                </button>
              </div>

              <div className="toolbar" style={{gap: '0.5rem', flexWrap: 'wrap'}}>
                <input
                  className="input"
                  style={{width: '130px'}}
                  value={newPeriod}
                  onChange={(e) => setNewPeriod(e.target.value)}
                  placeholder="2026-11"
                />
                <input
                  type="number"
                  step="any"
                  className="input"
                  style={{width: '130px'}}
                  value={newVal}
                  onChange={(e) => setNewVal(e.target.value)}
                  placeholder="13.9845"
                />
                <input
                  className="input"
                  style={{flex: 1, minWidth: '160px'}}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional note"
                />
                <label className="btn btnSm" style={{cursor: 'pointer'}}>
                  <Upload size={13} /> {ocrRunning ? 'Running OCR...' : 'Upload Poster + OCR'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      setOcrRunning(true);
                      setErr('');
                      try {
                        const res = await api.ocrUploadPoster(f);
                        setNewProof(res.imageUrl);
                        if (res.suggestedValue !== null) setNewVal(String(res.suggestedValue));
                        if (res.suggestedPeriod) setNewPeriod(res.suggestedPeriod);
                        setOcrRaw(res.rawText || res.ocrError || '');
                        setMsg('Poster uploaded & OCR pre-filled — please double-check before saving!');
                      } catch (e2) {
                        setErr(e2 instanceof Error ? e2.message : 'OCR failed.');
                      } finally {
                        setOcrRunning(false);
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btnPrimary btnSm"
                  onClick={async () => {
                    if (!newPeriod.trim() || !newVal.trim()) return;
                    await api.addWatcherHistory(histWatcher.id, {
                      period_label: newPeriod.trim(),
                      numeric_value: Number(newVal),
                      proof_url: newProof,
                      notes: newNotes,
                    });
                    setNewVal('');
                    setNewProof('');
                    setNewNotes('');
                    setOcrRaw('');
                    await openHistory(histWatcher);
                    await loadAll();
                  }}
                >
                  <Plus size={13} /> Save Period
                </button>
              </div>

              {ocrRaw && (
                <pre
                  style={{
                    margin: 0,
                    padding: '0.5rem',
                    borderRadius: '6px',
                    background: 'var(--surface-subtle)',
                    fontSize: '0.75rem',
                    maxHeight: '130px',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {ocrRaw}
                </pre>
              )}

              <div className="stack" style={{gap: '0.35rem'}}>
                {histItems.map((h) => (
                  <div
                    key={h.id}
                    className="rowBetween"
                    style={{
                      padding: '0.4rem 0.65rem',
                      borderRadius: '6px',
                      background: 'var(--surface-subtle)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span>
                      <strong>{h.period_label}</strong>: {histWatcher.prefix}
                      {h.numeric_value.toFixed(histWatcher.decimals)}
                      {histWatcher.suffix}
                      {h.notes && ` — ${h.notes}`}
                      {h.proof_url && (
                        <>
                          {' '}
                          <a href={h.proof_url} target="_blank" rel="noreferrer">
                            (Proof)
                          </a>
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      className="btn btnDanger btnSm"
                      onClick={async () => {
                        await api.deleteWatcherHistory(histWatcher.id, h.id);
                        await openHistory(histWatcher);
                        await loadAll();
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {subTab === 'reviews' && (
        <div className="stack">
          {reviews.length === 0 ? (
            <div className="panel" style={{textAlign: 'center', color: 'var(--text-muted)'}}>
              No pending OCR / rate double-checks.
            </div>
          ) : (
            reviews.map((rev) => {
              const edit = reviewEdits[rev.id] || {
                value: rev.candidate_value !== null ? String(rev.candidate_value) : '',
                period: rev.candidate_period,
                notes: '',
              };
              return (
                <div key={rev.id} className="panel stack">
                  <div className="rowBetween">
                    <strong>
                      {rev.watcher_name} — Pending Double-Check
                    </strong>
                    <span style={{fontSize: '0.76rem', color: 'var(--text-muted)'}}>
                      {rev.created_at.slice(0, 16)}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: '1rem',
                      alignItems: 'start',
                    }}
                  >
                    {rev.asset_url && /\.(jpe?g|png|webp)(\?|$)/i.test(rev.asset_url) && (
                      <a href={rev.asset_url} target="_blank" rel="noreferrer">
                        <img
                          src={rev.asset_url}
                          alt="Rate poster proof"
                          style={{
                            width: '100%',
                            maxHeight: '280px',
                            objectFit: 'contain',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                          }}
                        />
                      </a>
                    )}
                    <div className="stack">
                      <div className="toolbar">
                        <div className="fieldGroup" style={{flex: 1}}>
                          <label className="fieldLabel">Billing Period (YYYY-MM)</label>
                          <input
                            className="input"
                            value={edit.period}
                            onChange={(e) =>
                              setReviewEdits({
                                ...reviewEdits,
                                [rev.id]: {...edit, period: e.target.value},
                              })
                            }
                          />
                        </div>
                        <div className="fieldGroup" style={{flex: 1}}>
                          <label className="fieldLabel">
                            Verified Value ({rev.prefix} {rev.suffix})
                          </label>
                          <input
                            type="number"
                            step="any"
                            className="input"
                            value={edit.value}
                            onChange={(e) =>
                              setReviewEdits({
                                ...reviewEdits,
                                [rev.id]: {...edit, value: e.target.value},
                              })
                            }
                          />
                        </div>
                      </div>
                      <pre
                        style={{
                          margin: 0,
                          padding: '0.5rem',
                          borderRadius: '6px',
                          background: 'var(--surface-subtle)',
                          fontSize: '0.74rem',
                          maxHeight: '130px',
                          overflow: 'auto',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {rev.raw_ocr_text}
                      </pre>
                      <div className="toolbar">
                        <button
                          type="button"
                          className="btn btnPrimary btnSm"
                          onClick={async () => {
                            await api.approveWatcherReview(rev.id, {
                              numeric_value: Number(edit.value),
                              period_label: edit.period.trim(),
                              notes: edit.notes,
                            });
                            setMsg(`Approved & published ${rev.watcher_name} (${edit.period}).`);
                            await loadAll();
                          }}
                        >
                          <Check size={14} /> Approve &amp; Publish
                        </button>
                        <button
                          type="button"
                          className="btn btnDanger btnSm"
                          onClick={async () => {
                            await api.dismissWatcherReview(rev.id);
                            await loadAll();
                          }}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'requests' && (
        <div className="stack">
          {requests.length === 0 ? (
            <div className="panel" style={{textAlign: 'center', color: 'var(--text-muted)'}}>
              No community provider requests yet.
            </div>
          ) : (
            requests.map((req) => (
              <div key={req.id} className="panel rowBetween">
                <div>
                  <strong>{req.provider_name}</strong>{' '}
                  <span
                    className={`badge ${
                      req.status === 'added'
                        ? 'badgePublished'
                        : req.status === 'dismissed'
                          ? 'badgeDraft'
                          : 'badgePending'
                    }`}
                  >
                    {req.status}
                  </span>
                  <div style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
                    {req.website_url && (
                      <a href={req.website_url} target="_blank" rel="noreferrer">
                        {req.website_url}
                      </a>
                    )}
                    {req.notes && ` · ${req.notes}`}
                  </div>
                </div>
                <div className="toolbar">
                  {req.status === 'pending' && (
                    <button
                      type="button"
                      className="btn btnPrimary btnSm"
                      onClick={async () => {
                        await api.updateWatcherRequest(req.id, 'added');
                        await loadAll();
                      }}
                    >
                      Mark Added
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btnDanger btnSm"
                    onClick={async () => {
                      await api.deleteWatcherRequest(req.id);
                      await loadAll();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
