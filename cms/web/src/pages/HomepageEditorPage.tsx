import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Home,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  api,
  type HomepageSectionConfig,
  type SiteBranding,
} from '../api/client';
import {evaluateBrandContrast} from '../utils/contrast';

const DEFAULT_SECTIONS: HomepageSectionConfig[] = [
  {id: 'hero', enabled: true},
  {id: 'features', enabled: true},
  {id: 'latestDocs', enabled: false},
  {id: 'quickLinks', enabled: false},
];

const SECTION_LABELS: Record<HomepageSectionConfig['id'], string> = {
  hero: 'Hero Banner',
  features: 'Feature Cards Grid',
  latestDocs: 'Latest Published Docs (Auto)',
  quickLinks: 'Quick Links Bar',
};

export default function HomepageEditorPage() {
  const [branding, setBranding] = useState<SiteBranding>({
    title: 'Docs Hub',
    tagline: '',
    navbarTitle: 'Docs Hub',
    logoUrl: 'img/logo.svg',
    footerCopyright: '',
    primaryColor: '#2e8555',
    heroTitle: '',
    heroSubtitle: '',
    heroPrimaryBtnLabel: 'Read the Docs',
    heroPrimaryBtnTo: '/docs/intro',
    heroSecondaryBtnLabel: 'Open CMS Admin',
    heroSecondaryBtnTo: 'pathname:///admin/',
    announcementEnabled: false,
    announcementText: '',
    featureCards: [],
    quickLinks: [],
    homepageSections: DEFAULT_SECTIONS,
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        if (res.settings.branding && typeof res.settings.branding === 'object') {
          const b = res.settings.branding as Partial<SiteBranding>;
          setBranding((prev) => ({
            ...prev,
            ...b,
            homepageSections:
              Array.isArray(b.homepageSections) && b.homepageSections.length > 0
                ? b.homepageSections
                : DEFAULT_SECTIONS,
            featureCards: Array.isArray(b.featureCards) ? b.featureCards : [],
            quickLinks: Array.isArray(b.quickLinks) ? b.quickLinks : [],
          }));
        }
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Failed to load homepage settings.'));
  }, []);

  const primaryColor = branding.primaryColor || '#2e8555';
  const contrast = useMemo(() => evaluateBrandContrast(primaryColor), [primaryColor]);
  const sections = branding.homepageSections || DEFAULT_SECTIONS;
  const cards = branding.featureCards || [];
  const quickLinks = branding.quickLinks || [];

  function moveSection(idx: number, delta: number) {
    const target = idx + delta;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setBranding({...branding, homepageSections: next});
  }

  function toggleSection(id: HomepageSectionConfig['id']) {
    setBranding({
      ...branding,
      homepageSections: sections.map((s) =>
        s.id === id ? {...s, enabled: !s.enabled} : s,
      ),
    });
  }

  async function handleSave() {
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      await api.saveSettings({branding});
      setMsg('Homepage saved & Docusaurus rebuild triggered!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save homepage.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      {err && <div className="alertError">{err}</div>}
      {msg && <div className="alertSuccess">{msg}</div>}

      <div className="panel rowBetween">
        <div className="toolbar">
          <Home size={16} />
          <strong>Landing &amp; Hero Page Builder</strong>
          <span style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
            Edit your front page with live adaptive color contrast preview
          </span>
        </div>
        <button
          type="button"
          className="btn btnPrimary btnSm"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          <Save size={14} /> {saving ? 'Saving...' : 'Save Homepage & Rebuild'}
        </button>
      </div>

      {/* Live Visual Preview */}
      <div className="panel stack" style={{gap: '0.75rem'}}>
        <div className="rowBetween">
          <div className="toolbar">
            <Eye size={15} />
            <strong>Live Front Page Preview</strong>
          </div>
          <span
            className={`badge ${
              contrast.heroGrade === 'Low Contrast' ? 'badgeRejected' : 'badgePublished'
            }`}
          >
            Hero Contrast: {contrast.heroRatio}:1 ({contrast.heroGrade}) · Auto{' '}
            {contrast.bestHeroInk === '#ffffff' ? 'White' : 'Dark'} Ink
          </span>
        </div>

        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: '10px',
            overflow: 'hidden',
            background: 'var(--surface)',
          }}
        >
          {branding.announcementEnabled && branding.announcementText && (
            <div
              style={{
                background: primaryColor,
                color: contrast.bestHeroInk,
                textAlign: 'center',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                borderBottom: '1px solid rgba(0,0,0,0.1)',
              }}
            >
              {branding.announcementText}
            </div>
          )}

          {sections
            .filter((s) => s.enabled)
            .map((sec) => {
              if (sec.id === 'hero') {
                return (
                  <div
                    key="hero"
                    style={{
                      background: primaryColor,
                      color: contrast.bestHeroInk,
                      padding: '2.2rem 1.5rem',
                      textAlign: 'center',
                    }}
                  >
                    <h2 style={{margin: '0 0 0.5rem', fontSize: '1.65rem', color: contrast.bestHeroInk}}>
                      {branding.heroTitle?.trim() || branding.title || 'Docs Hub'}
                    </h2>
                    <p
                      style={{
                        margin: '0 auto 1.1rem',
                        maxWidth: '580px',
                        opacity: 0.92,
                        fontSize: '0.95rem',
                      }}
                    >
                      {branding.heroSubtitle?.trim() || branding.tagline || 'Your documentation subtitle'}
                    </p>
                    <div style={{display: 'flex', justifyContent: 'center', gap: '0.65rem', flexWrap: 'wrap'}}>
                      <span
                        style={{
                          padding: '0.45rem 1rem',
                          borderRadius: '6px',
                          background: contrast.bestHeroBtnBg,
                          color: contrast.bestHeroBtnText,
                          fontWeight: 600,
                          fontSize: '0.84rem',
                        }}
                      >
                        {branding.heroPrimaryBtnLabel || 'Read the Docs'}
                      </span>
                      {branding.heroSecondaryBtnLabel && (
                        <span
                          style={{
                            padding: '0.45rem 1rem',
                            borderRadius: '6px',
                            border: `1px solid ${contrast.bestHeroInk}`,
                            color: contrast.bestHeroInk,
                            fontWeight: 600,
                            fontSize: '0.84rem',
                          }}
                        >
                          {branding.heroSecondaryBtnLabel}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }
              if (sec.id === 'features') {
                return (
                  <div
                    key="features"
                    style={{
                      padding: '1.25rem',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                      gap: '0.85rem',
                    }}
                  >
                    {(cards.length > 0
                      ? cards
                      : [{title: 'Feature Card', description: 'Add cards below to highlight key sections.'}]
                    ).map((c, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '0.8rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border)',
                          background: 'var(--surface-subtle)',
                        }}
                      >
                        <strong style={{fontSize: '0.88rem'}}>{c.title || 'Untitled'}</strong>
                        <p style={{margin: '0.35rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)'}}>
                          {c.description || 'Description...'}
                        </p>
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec.id === 'latestDocs') {
                return (
                  <div
                    key="latestDocs"
                    style={{
                      padding: '0.9rem 1.25rem',
                      borderTop: '1px solid var(--border)',
                      fontSize: '0.82rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <strong>Latest Published Docs</strong> — Automatically displays your 6 newest published guides.
                  </div>
                );
              }
              if (sec.id === 'quickLinks') {
                return (
                  <div
                    key="quickLinks"
                    style={{
                      padding: '0.9rem 1.25rem',
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    {quickLinks.length === 0 ? (
                      <span style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
                        Quick Links Bar (add links below)
                      </span>
                    ) : (
                      quickLinks.map((q, idx) => (
                        <span key={idx} className="badge badgeDraft">
                          {q.label || 'Link'}
                        </span>
                      ))
                    )}
                  </div>
                );
              }
              return null;
            })}
        </div>
      </div>

      {/* Section Order & Visibility */}
      <div className="panel stack">
        <strong>1. Page Sections (Toggle &amp; Reorder)</strong>
        <div className="stack" style={{gap: '0.45rem'}}>
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="rowBetween"
              style={{
                padding: '0.55rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'var(--surface-subtle)',
              }}
            >
              <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.86rem'}}>
                <input
                  type="checkbox"
                  checked={sec.enabled}
                  onChange={() => toggleSection(sec.id)}
                />
                {SECTION_LABELS[sec.id]}
              </label>
              <div className="toolbar">
                <button
                  type="button"
                  className="btn btnSm"
                  disabled={idx === 0}
                  onClick={() => moveSection(idx, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="btn btnSm"
                  disabled={idx === sections.length - 1}
                  onClick={() => moveSection(idx, 1)}
                >
                  <ArrowDown size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hero Banner & Announcement Bar */}
      <div className="panel stack">
        <strong>2. Hero Banner &amp; Announcement Bar</strong>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="hp-title">Hero Headline (blank = Site Title)</label>
            <input
              id="hp-title"
              className="input"
              value={branding.heroTitle || ''}
              onChange={(e) => setBranding({...branding, heroTitle: e.target.value})}
              placeholder={branding.title}
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="hp-sub">Hero Subtitle (blank = Tagline)</label>
            <input
              id="hp-sub"
              className="input"
              value={branding.heroSubtitle || ''}
              onChange={(e) => setBranding({...branding, heroSubtitle: e.target.value})}
              placeholder={branding.tagline}
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="hp-b1-lbl">Primary Button Label</label>
            <input
              id="hp-b1-lbl"
              className="input"
              value={branding.heroPrimaryBtnLabel || ''}
              onChange={(e) => setBranding({...branding, heroPrimaryBtnLabel: e.target.value})}
              placeholder="Read the Docs"
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="hp-b1-to">Primary Button Link</label>
            <input
              id="hp-b1-to"
              className="input"
              value={branding.heroPrimaryBtnTo || ''}
              onChange={(e) => setBranding({...branding, heroPrimaryBtnTo: e.target.value})}
              placeholder="/docs/intro"
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="hp-b2-lbl">Secondary Button Label (optional)</label>
            <input
              id="hp-b2-lbl"
              className="input"
              value={branding.heroSecondaryBtnLabel || ''}
              onChange={(e) => setBranding({...branding, heroSecondaryBtnLabel: e.target.value})}
              placeholder="Leave blank to hide"
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="hp-b2-to">Secondary Button Link</label>
            <input
              id="hp-b2-to"
              className="input"
              value={branding.heroSecondaryBtnTo || ''}
              onChange={(e) => setBranding({...branding, heroSecondaryBtnTo: e.target.value})}
              placeholder="pathname:///admin/"
            />
          </div>
        </div>

        <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600}}>
          <input
            type="checkbox"
            checked={Boolean(branding.announcementEnabled)}
            onChange={(e) => setBranding({...branding, announcementEnabled: e.target.checked})}
          />
          Show Top Announcement Bar
        </label>
        {branding.announcementEnabled && (
          <input
            className="input"
            value={branding.announcementText || ''}
            onChange={(e) => setBranding({...branding, announcementText: e.target.value})}
            placeholder="e.g. New guides are live! Check out our Quick Start."
          />
        )}
      </div>

      {/* Feature Cards (1-6) */}
      <div className="panel stack">
        <div className="rowBetween">
          <strong>3. Feature Cards ({cards.length}/6)</strong>
          {cards.length < 6 && (
            <button
              type="button"
              className="btn btnSm"
              onClick={() =>
                setBranding({
                  ...branding,
                  featureCards: [...cards, {title: '', description: ''}],
                })
              }
            >
              <Plus size={14} /> Add Card
            </button>
          )}
        </div>
        <div className="stack" style={{gap: '0.65rem'}}>
          {cards.map((card, idx) => (
            <div
              key={idx}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 2fr auto',
                gap: '0.6rem',
                alignItems: 'center',
              }}
            >
              <input
                className="input"
                value={card.title}
                onChange={(e) => {
                  const next = [...cards];
                  next[idx] = {...card, title: e.target.value};
                  setBranding({...branding, featureCards: next});
                }}
                placeholder="Card Title"
              />
              <input
                className="input"
                value={card.description}
                onChange={(e) => {
                  const next = [...cards];
                  next[idx] = {...card, description: e.target.value};
                  setBranding({...branding, featureCards: next});
                }}
                placeholder="Short description..."
              />
              <button
                type="button"
                className="btn btnDanger btnSm"
                onClick={() =>
                  setBranding({
                    ...branding,
                    featureCards: cards.filter((_, i) => i !== idx),
                  })
                }
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Links */}
      <div className="panel stack">
        <div className="rowBetween">
          <strong>4. Quick Links Bar ({quickLinks.length})</strong>
          <button
            type="button"
            className="btn btnSm"
            onClick={() =>
              setBranding({
                ...branding,
                quickLinks: [...quickLinks, {label: '', to: '/docs/intro'}],
              })
            }
          >
            <Plus size={14} /> Add Link
          </button>
        </div>
        <div className="stack" style={{gap: '0.55rem'}}>
          {quickLinks.map((ql, idx) => (
            <div
              key={idx}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1.5fr auto',
                gap: '0.6rem',
                alignItems: 'center',
              }}
            >
              <input
                className="input"
                value={ql.label}
                onChange={(e) => {
                  const next = [...quickLinks];
                  next[idx] = {...ql, label: e.target.value};
                  setBranding({...branding, quickLinks: next});
                }}
                placeholder="Button Label"
              />
              <input
                className="input"
                value={ql.to}
                onChange={(e) => {
                  const next = [...quickLinks];
                  next[idx] = {...ql, to: e.target.value};
                  setBranding({...branding, quickLinks: next});
                }}
                placeholder="/docs/getting-started/quick-start"
              />
              <button
                type="button"
                className="btn btnDanger btnSm"
                onClick={() =>
                  setBranding({
                    ...branding,
                    quickLinks: quickLinks.filter((_, i) => i !== idx),
                  })
                }
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
