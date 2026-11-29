import React, {useEffect, useState} from 'react';
import {
  AlertTriangle,
  Copy,
  KeyRound,
  Link2,
  LogOut,
  Plus,
  QrCode,
  SearchCheck,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  api,
  type ApiKeyInfo,
  type BrokenLinkIssue,
  type RedirectRule,
  type SessionInfo,
  type User,
} from '../api/client';

interface Props {
  user: User;
  mode?: 'all' | 'security' | 'integrations';
}

export default function SettingsToolsPanel({user, mode = 'all'}: Props) {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // #6 2FA & Active Sessions
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [disablePw, setDisablePw] = useState('');
  const [sessions, setSessions] = useState<SessionInfo[]>([]);

  // #4 301 Redirects
  const [redirects, setRedirects] = useState<RedirectRule[]>([]);
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState(301);

  // #13 Broken Links Scanner
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{
    scannedPosts: number;
    issues: BrokenLinkIssue[];
  } | null>(null);

  // #20 Scoped Read-Only API Keys
  const [apiKeys, setApiKeys] = useState<ApiKeyInfo[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdRawKey, setCreatedRawKey] = useState('');

  async function loadAll() {
    try {
      const sRes = await api.listSessions();
      setSessions(sRes.sessions);
      if (user.role !== 'contributor') {
        const rRes = await api.listRedirects();
        setRedirects(rRes.redirects);
      }
      if (user.role === 'admin') {
        const kRes = await api.listApiKeys();
        setApiKeys(kRes.apiKeys);
      }
    } catch {
      // ignore initial load errors
    }
  }

  useEffect(() => {
    void loadAll();
  }, [user.role]);

  return (
    <div className="stack">
      {err && <div className="alertError">{err}</div>}
      {msg && <div className="alertSuccess">{msg}</div>}

      {/* #6 Two-Factor Authentication & Active Sessions */}
      {(mode === 'all' || mode === 'security') && (
      <div className="panel stack">
        <div className="rowBetween">
          <div className="toolbar">
            <ShieldCheck size={16} />
            <strong>Account Security: 2FA (Authenticator App) &amp; Active Sessions</strong>
          </div>
          <div className="toolbar">
            <button
              type="button"
              className="btn btnSm btnPrimary"
              onClick={async () => {
                setErr('');
                setMsg('');
                try {
                  const res = await api.setup2fa();
                  setQrDataUrl(res.qrDataUrl);
                  setTotpSecret(res.secret);
                } catch (e) {
                  setErr(e instanceof Error ? e.message : '2FA setup failed.');
                }
              }}
            >
              <QrCode size={14} /> Setup 2FA QR
            </button>
            <button
              type="button"
              className="btn btnSm"
              onClick={async () => {
                setErr('');
                setMsg('');
                try {
                  await api.revokeOtherSessions();
                  setMsg('Signed out all other devices.');
                  await loadAll();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : 'Failed to revoke sessions.');
                }
              }}
            >
              <LogOut size={14} /> Sign Out Other Devices
            </button>
          </div>
        </div>

        {qrDataUrl && (
          <div
            className="stack"
            style={{
              padding: '0.85rem',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              background: 'var(--surface-subtle)',
            }}
          >
            <div style={{display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap'}}>
              <img
                src={qrDataUrl}
                alt="2FA QR Code"
                style={{width: '150px', height: '150px', borderRadius: '8px', background: '#fff', padding: '4px'}}
              />
              <div className="stack" style={{flex: 1, minWidth: '220px'}}>
                <div style={{fontSize: '0.86rem'}}>
                  Scan with Google Authenticator, Authy, or 1Password, or enter secret:
                  <br />
                  <code>{totpSecret}</code>
                </div>
                <div className="toolbar">
                  <input
                    className="input"
                    style={{maxWidth: '180px'}}
                    placeholder="6-digit code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btnPrimary btnSm"
                    onClick={async () => {
                      setErr('');
                      setMsg('');
                      try {
                        await api.enable2fa(totpCode.trim());
                        setQrDataUrl('');
                        setTotpCode('');
                        setMsg('Two-Factor Authentication enabled!');
                      } catch (e) {
                        setErr(e instanceof Error ? e.message : 'Invalid code.');
                      }
                    }}
                  >
                    Verify &amp; Enable 2FA
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="toolbar" style={{gap: '0.5rem'}}>
          <input
            type="password"
            className="input"
            style={{maxWidth: '240px'}}
            placeholder="Current password to disable 2FA"
            value={disablePw}
            onChange={(e) => setDisablePw(e.target.value)}
          />
          <button
            type="button"
            className="btn btnSm"
            disabled={!disablePw}
            onClick={async () => {
              setErr('');
              setMsg('');
              try {
                await api.disable2fa(disablePw);
                setDisablePw('');
                setMsg('2FA disabled on your account.');
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Failed to disable 2FA.');
              }
            }}
          >
            Disable 2FA
          </button>
        </div>

        <div className="stack" style={{gap: '0.35rem'}}>
          <strong style={{fontSize: '0.84rem'}}>Active Sessions ({sessions.length})</strong>
          {sessions.map((s) => (
            <div
              key={s.id}
              className="rowBetween"
              style={{
                fontSize: '0.8rem',
                padding: '0.45rem 0.65rem',
                borderRadius: '6px',
                background: 'var(--surface-subtle)',
              }}
            >
              <div>
                <strong>{s.is_current ? 'Current Device' : 'Other Session'}</strong> ·{' '}
                <span>{s.ip_address || 'unknown IP'}</span>
                <div style={{color: 'var(--text-muted)', fontSize: '0.75rem'}}>
                  {(s.user_agent || 'Browser').slice(0, 80)} · Created {s.created_at.slice(0, 16)}
                </div>
              </div>
              {!s.is_current && (
                <button
                  type="button"
                  className="btn btnDanger btnSm"
                  onClick={async () => {
                    await api.revokeSession(s.id);
                    await loadAll();
                  }}
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      )}

      {/* #4 301 Redirect Manager */}
      {(mode === 'all' || mode === 'integrations') && user.role !== 'contributor' && (
        <div className="panel stack">
          <div className="toolbar">
            <Link2 size={16} />
            <strong>301 Redirect Manager</strong>
          </div>
          <form
            className="toolbar"
            onSubmit={async (e) => {
              e.preventDefault();
              setErr('');
              setMsg('');
              try {
                await api.createRedirect({
                  from_path: fromPath.trim(),
                  to_path: toPath.trim(),
                  status_code: statusCode,
                });
                setFromPath('');
                setToPath('');
                setMsg('Redirect rule added.');
                await loadAll();
              } catch (e2) {
                setErr(e2 instanceof Error ? e2.message : 'Failed to create redirect.');
              }
            }}
          >
            <input
              className="input"
              style={{flex: 1, minWidth: '170px'}}
              required
              placeholder="/old-guide-url"
              value={fromPath}
              onChange={(e) => setFromPath(e.target.value)}
            />
            <input
              className="input"
              style={{flex: 1, minWidth: '170px'}}
              required
              placeholder="/docs/new-guide-url"
              value={toPath}
              onChange={(e) => setToPath(e.target.value)}
            />
            <select
              className="select"
              style={{width: 'auto'}}
              value={statusCode}
              onChange={(e) => setStatusCode(Number(e.target.value))}
            >
              <option value={301}>301 Permanent</option>
              <option value={302}>302 Temporary</option>
            </select>
            <button type="submit" className="btn btnPrimary btnSm">
              <Plus size={14} /> Add
            </button>
          </form>

          {redirects.length > 0 && (
            <div className="stack" style={{gap: '0.35rem'}}>
              {redirects.map((r) => (
                <div
                  key={r.id}
                  className="rowBetween"
                  style={{
                    fontSize: '0.82rem',
                    padding: '0.45rem 0.65rem',
                    borderRadius: '6px',
                    background: 'var(--surface-subtle)',
                  }}
                >
                  <span>
                    <code>{r.from_path}</code> → <code>{r.to_path}</code>{' '}
                    <span className="badge badgeDraft">{r.status_code}</span>{' '}
                    <span className="num" style={{color: 'var(--text-muted)'}}>
                      ({r.hits} hits)
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btnDanger btnSm"
                    onClick={async () => {
                      await api.deleteRedirect(r.id);
                      await loadAll();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* #13 Broken Link & Broken Image Scanner */}
      {(mode === 'all' || mode === 'integrations') && user.role !== 'contributor' && (
        <div className="panel stack">
          <div className="rowBetween">
            <div className="toolbar">
              <SearchCheck size={16} />
              <strong>Broken Link &amp; Missing Image Scanner</strong>
            </div>
            <button
              type="button"
              className="btn btnPrimary btnSm"
              disabled={scanning}
              onClick={async () => {
                setScanning(true);
                setErr('');
                try {
                  const res = await api.scanBrokenLinks();
                  setScanResult(res);
                } catch (e) {
                  setErr(e instanceof Error ? e.message : 'Scan failed.');
                } finally {
                  setScanning(false);
                }
              }}
            >
              {scanning ? 'Scanning...' : 'Run Audit Scan'}
            </button>
          </div>
          {scanResult && (
            <div className="stack" style={{gap: '0.4rem'}}>
              <div style={{fontSize: '0.84rem', color: 'var(--text-muted)'}}>
                Scanned {scanResult.scannedPosts} posts — found{' '}
                <strong>{scanResult.issues.length}</strong> issue(s).
              </div>
              {scanResult.issues.map((iss, idx) => (
                <div
                  key={`${iss.post_id}-${idx}`}
                  className="rowBetween"
                  style={{
                    fontSize: '0.82rem',
                    padding: '0.45rem 0.65rem',
                    borderRadius: '6px',
                    background: 'var(--surface-subtle)',
                  }}
                >
                  <span style={{display: 'inline-flex', alignItems: 'center', gap: '0.4rem'}}>
                    <AlertTriangle size={14} color="var(--danger)" />
                    <strong>{iss.post_title}</strong>:{' '}
                    <code>{iss.target}</code>
                  </span>
                  <span className="badge badgeRejected">{iss.type.replace('_', ' ')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* #20 Scoped Read-Only API Keys */}
      {(mode === 'all' || mode === 'security') && user.role === 'admin' && (
        <div className="panel stack">
          <div className="toolbar">
            <KeyRound size={16} />
            <strong>Scoped Read-Only API Keys (Header: X-API-Key)</strong>
          </div>
          <form
            className="toolbar"
            onSubmit={async (e) => {
              e.preventDefault();
              setErr('');
              setMsg('');
              try {
                const res = await api.createApiKey(newKeyName.trim());
                setCreatedRawKey(res.raw_key);
                setNewKeyName('');
                setMsg('Read-only API key created. Copy it now — it will not be shown again.');
                await loadAll();
              } catch (e2) {
                setErr(e2 instanceof Error ? e2.message : 'Failed to create API key.');
              }
            }}
          >
            <input
              className="input"
              style={{flex: 1, minWidth: '200px'}}
              required
              placeholder="e.g. Home Assistant, Discord Bot"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
            />
            <button type="submit" className="btn btnPrimary btnSm">
              <Plus size={14} /> Generate Key
            </button>
          </form>

          {createdRawKey && (
            <div className="alertSuccess rowBetween">
              <code>{createdRawKey}</code>
              <button
                type="button"
                className="btn btnSm"
                onClick={() => void navigator.clipboard?.writeText(createdRawKey)}
              >
                <Copy size={13} /> Copy
              </button>
            </div>
          )}

          {apiKeys.length > 0 && (
            <div className="stack" style={{gap: '0.35rem'}}>
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="rowBetween"
                  style={{
                    fontSize: '0.82rem',
                    padding: '0.45rem 0.65rem',
                    borderRadius: '6px',
                    background: 'var(--surface-subtle)',
                  }}
                >
                  <span>
                    <strong>{k.name}</strong> · <code>{k.key_prefix}…</code>{' '}
                    <span className="badge badgeDraft">{k.scopes}</span>
                    {k.last_used_at && (
                      <span style={{color: 'var(--text-muted)', marginLeft: '0.4rem'}}>
                        Last used {k.last_used_at.slice(0, 16)}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="btn btnDanger btnSm"
                    onClick={async () => {
                      await api.deleteApiKey(k.id);
                      await loadAll();
                    }}
                  >
                    <Trash2 size={13} /> Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
