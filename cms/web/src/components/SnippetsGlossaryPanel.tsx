import React, {useEffect, useState} from 'react';
import {BookOpen, Layers, Plus, Trash2} from 'lucide-react';
import {api, type GlossaryItem, type SnippetItem, type User} from '../api/client';

export default function SnippetsGlossaryPanel({user}: {user: User}) {
  const [snippets, setSnippets] = useState<SnippetItem[]>([]);
  const [terms, setTerms] = useState<GlossaryItem[]>([]);
  const [snName, setSnName] = useState('');
  const [snSlug, setSnSlug] = useState('');
  const [snDesc, setSnDesc] = useState('');
  const [snBody, setSnBody] = useState('');

  const [gTerm, setGTerm] = useState('');
  const [gDef, setGDef] = useState('');
  const [gCat, setGCat] = useState('Solar');
  const [gUrl, setGUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const canEdit = user.role !== 'contributor';

  async function loadAll() {
    try {
      const [sRes, gRes] = await Promise.all([api.listSnippets(), api.listGlossary()]);
      setSnippets(sRes.snippets);
      setTerms(gRes.terms);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleAddSnippet(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.createSnippet({
        name: snName,
        slug: snSlug || undefined,
        description: snDesc,
        content_mdx: snBody,
      });
      setSnName('');
      setSnSlug('');
      setSnDesc('');
      setSnBody('');
      setNotice('Snippet saved! Embed it anywhere using {{snippet:slug}}.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create snippet.');
    }
  }

  async function handleAddGlossary(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.createGlossaryTerm({
        term: gTerm,
        definition: gDef,
        category: gCat,
        url: gUrl,
      });
      setGTerm('');
      setGDef('');
      setGUrl('');
      setNotice('Glossary term added! Insert via <GlossaryTerm term="..." />.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add glossary term.');
    }
  }

  return (
    <div className="stack" style={{gap: '1rem'}}>
      {error && <div className="alertError">{error}</div>}
      {notice && <div className="alertSuccess">{notice}</div>}

      {/* #4 Reusable Content Snippets */}
      <div className="panel stack" style={{gap: '0.75rem'}}>
        <div className="toolbar">
          <Layers size={16} />
          <strong>Reusable Content Snippets ({snippets.length})</strong>
        </div>
        <div style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
          Define reusable MDX blocks (disclaimers, safety notices, net-metering checklists) and embed them in any guide with <code>{'{{snippet:slug}}'}</code>.
        </div>

        {canEdit && (
          <form className="stack" style={{gap: '0.55rem'}} onSubmit={(e) => void handleAddSnippet(e)}>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.55rem'}}>
              <input
                className="input"
                placeholder="Snippet Name (e.g. Solar Safety Notice)"
                value={snName}
                onChange={(e) => setSnName(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Slug (auto if blank, e.g. safety-notice)"
                value={snSlug}
                onChange={(e) => setSnSlug(e.target.value)}
              />
              <input
                className="input"
                placeholder="Short description (optional)"
                value={snDesc}
                onChange={(e) => setSnDesc(e.target.value)}
              />
            </div>
            <textarea
              className="input"
              rows={3}
              placeholder="Markdown / MDX content (supports callouts, links, tables...)"
              value={snBody}
              onChange={(e) => setSnBody(e.target.value)}
              required
            />
            <div>
              <button type="submit" className="btn btnPrimary btnSm">
                <Plus size={14} /> Save Snippet
              </button>
            </div>
          </form>
        )}

        {snippets.length > 0 && (
          <div className="stack" style={{gap: '0.4rem'}}>
            {snippets.map((s) => (
              <div
                key={s.id}
                className="rowBetween"
                style={{padding: '0.5rem 0.7rem', borderRadius: 8, background: 'var(--bg-muted)', fontSize: '0.84rem'}}
              >
                <div>
                  <strong>{s.name}</strong>{' '}
                  <code>{`{{snippet:${s.slug}}}`}</code>
                  {s.description && (
                    <div style={{fontSize: '0.76rem', color: 'var(--text-muted)'}}>{s.description}</div>
                  )}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    className="btn btnDanger btnSm"
                    onClick={async () => {
                      await api.deleteSnippet(s.id);
                      await loadAll();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* #9 Glossary / Technical Term Tooltips */}
      <div className="panel stack" style={{gap: '0.75rem'}}>
        <div className="toolbar">
          <BookOpen size={16} />
          <strong>Glossary &amp; Hover Tooltips ({terms.length})</strong>
        </div>
        <div style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
          Define technical terms (MPPT, LiFePO4, DoD, Net Metering) to display instant hover tooltips in guides via <code>{'<GlossaryTerm term="MPPT" />'}</code>.
        </div>

        {canEdit && (
          <form className="stack" style={{gap: '0.55rem'}} onSubmit={(e) => void handleAddGlossary(e)}>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.55rem'}}>
              <input
                className="input"
                placeholder="Term (e.g. MPPT, LiFePO4)"
                value={gTerm}
                onChange={(e) => setGTerm(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Category (e.g. Solar, Battery)"
                value={gCat}
                onChange={(e) => setGCat(e.target.value)}
              />
              <input
                className="input"
                placeholder="Optional doc link (/docs/...)"
                value={gUrl}
                onChange={(e) => setGUrl(e.target.value)}
              />
            </div>
            <textarea
              className="input"
              rows={2}
              placeholder="Clear beginner-friendly definition shown on hover..."
              value={gDef}
              onChange={(e) => setGDef(e.target.value)}
              required
            />
            <div>
              <button type="submit" className="btn btnPrimary btnSm">
                <Plus size={14} /> Add Glossary Term
              </button>
            </div>
          </form>
        )}

        {terms.length > 0 && (
          <div className="stack" style={{gap: '0.4rem'}}>
            {terms.map((t) => (
              <div
                key={t.id}
                className="rowBetween"
                style={{padding: '0.5rem 0.7rem', borderRadius: 8, background: 'var(--bg-muted)', fontSize: '0.84rem'}}
              >
                <div>
                  <strong>{t.term}</strong>{' '}
                  <span className="badge badgeDraft">{t.category}</span>
                  <div style={{fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2}}>
                    {t.definition}
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    className="btn btnDanger btnSm"
                    onClick={async () => {
                      await api.deleteGlossaryTerm(t.id);
                      await loadAll();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
