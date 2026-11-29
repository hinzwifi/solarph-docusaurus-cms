import React, {useEffect, useState} from 'react';
import {startRegistration} from '@simplewebauthn/browser';
import {
  Bot,
  CheckCircle2,
  Fingerprint,
  GitBranch,
  HardDrive,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {api, type User} from '../api/client';

interface Props {
  user: User;
  mode?: 'all' | 'storage' | 'security' | 'integrations';
}

export default function ServerIntegrationsPanel({user, mode = 'all'}: Props) {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // #9 Passkeys
  const [passkeys, setPasskeys] = useState<
    {id: number; name: string; credential_id: string; created_at: string}[]
  >([]);
  const [passkeyName, setPasskeyName] = useState('');

  // #1 In-UI Storage & S3 Settings
  const [storageProvider, setStorageProvider] = useState<'local' | 's3' | 'r2'>('local');
  const [s3Endpoint, setS3Endpoint] = useState('');
  const [s3Bucket, setS3Bucket] = useState('');
  const [s3Region, setS3Region] = useState('us-east-1');
  const [s3ForcePath, setS3ForcePath] = useState(true);
  const [s3AccessKey, setS3AccessKey] = useState('');
  const [s3SecretKey, setS3SecretKey] = useState('');
  const [s3PublicUrl, setS3PublicUrl] = useState('');
  const [s3HasCreds, setS3HasCreds] = useState(false);

  // #4 Git Sync
  const [gitEnabled, setGitEnabled] = useState(false);
  const [gitRepoUrl, setGitRepoUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('main');
  const [gitToken, setGitToken] = useState('');
  const [gitHasToken, setGitHasToken] = useState(false);
  const [gitAuthorName, setGitAuthorName] = useState('Docusaurus CMS');
  const [gitAuthorEmail, setGitAuthorEmail] = useState('cms@localhost');
  const [gitBusy, setGitBusy] = useState(false);

  // #8 AI Writing Assistant
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiProvider, setAiProvider] = useState<'ollama' | 'openai'>('ollama');
  const [aiBaseUrl, setAiBaseUrl] = useState('http://ollama:11434');
  const [aiModel, setAiModel] = useState('llama3.2');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiHasKey, setAiHasKey] = useState(false);

  async function loadAll() {
    try {
      const pk = await api.listPasskeys();
      setPasskeys(pk.passkeys);
      if (user.role === 'admin') {
        const [st, gt, ai] = await Promise.all([
          api.getStorageConfig(),
          api.getGitConfig(),
          api.getAiConfig(),
        ]);
        setStorageProvider(st.config.storageProvider);
        setS3Endpoint(st.config.s3.endpoint || '');
        setS3Bucket(st.config.s3.bucket || '');
        setS3Region(st.config.s3.region || 'us-east-1');
        setS3ForcePath(st.config.s3.forcePathStyle);
        setS3PublicUrl(st.config.s3.publicUrl || '');
        setS3HasCreds(st.config.s3.hasCredentials);

        setGitEnabled(gt.config.enabled);
        setGitRepoUrl(gt.config.repoUrl || '');
        setGitBranch(gt.config.branch || 'main');
        setGitHasToken(gt.config.hasToken);
        setGitAuthorName(gt.config.authorName || 'Docusaurus CMS');
        setGitAuthorEmail(gt.config.authorEmail || 'cms@localhost');

        setAiEnabled(ai.config.enabled);
        setAiProvider(ai.config.provider);
        setAiBaseUrl(ai.config.baseUrl || 'http://ollama:11434');
        setAiModel(ai.config.model || 'llama3.2');
        setAiHasKey(ai.config.hasApiKey);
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

      {/* #9 Passkeys (WebAuthn) */}
      {(mode === 'all' || mode === 'security') && (
      <div className="panel stack">
        <div className="rowBetween">
          <div className="toolbar">
            <Fingerprint size={16} />
            <strong>Passkeys (FaceID / TouchID / YubiKey / Windows Hello)</strong>
          </div>
        </div>
        <div className="toolbar">
          <input
            className="input"
            style={{maxWidth: '240px'}}
            placeholder="Device label (e.g. MacBook TouchID)"
            value={passkeyName}
            onChange={(e) => setPasskeyName(e.target.value)}
          />
          <button
            type="button"
            className="btn btnPrimary btnSm"
            onClick={async () => {
              setErr('');
              setMsg('');
              try {
                const {options} = await api.passkeyRegisterOptions();
                const att = await startRegistration({optionsJSON: options as never});
                await api.passkeyRegisterVerify(att, passkeyName.trim() || 'Passkey');
                setPasskeyName('');
                setMsg('Passkey registered! You can now sign in passwordlessly.');
                await loadAll();
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Passkey registration failed.');
              }
            }}
          >
            <Fingerprint size={14} /> Register New Passkey
          </button>
        </div>
        {passkeys.length > 0 && (
          <div className="stack" style={{gap: '0.35rem'}}>
            {passkeys.map((pk) => (
              <div
                key={pk.id}
                className="rowBetween"
                style={{
                  fontSize: '0.82rem',
                  padding: '0.45rem 0.65rem',
                  borderRadius: '6px',
                  background: 'var(--surface-subtle)',
                }}
              >
                <span>
                  <strong>{pk.name}</strong> · Added {pk.created_at.slice(0, 10)}
                </span>
                <button
                  type="button"
                  className="btn btnDanger btnSm"
                  onClick={async () => {
                    await api.deletePasskey(pk.id);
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

      {/* #1 In-UI Storage & Self-Hosted S3 Editor + Test Connection */}
      {(mode === 'all' || mode === 'storage') && user.role === 'admin' && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr('');
            setMsg('');
            try {
              await api.saveStorageConfig({
                storageProvider,
                s3: {
                  endpoint: s3Endpoint.trim(),
                  bucket: s3Bucket.trim(),
                  region: s3Region.trim() || 'us-east-1',
                  forcePathStyle: s3ForcePath,
                  publicUrl: s3PublicUrl.trim(),
                  ...(s3AccessKey.trim() ? {accessKeyId: s3AccessKey.trim()} : {}),
                  ...(s3SecretKey.trim() ? {secretAccessKey: s3SecretKey.trim()} : {}),
                },
              });
              setS3AccessKey('');
              setS3SecretKey('');
              setMsg('Storage settings saved and applied live!');
              await loadAll();
            } catch (e2) {
              setErr(e2 instanceof Error ? e2.message : 'Failed to save storage settings.');
            }
          }}
        >
          <div className="rowBetween">
            <div className="toolbar">
              <HardDrive size={16} />
              <strong>In-UI Storage &amp; Self-Hosted S3 Configuration (MinIO, Garage, SeaweedFS, B2, AWS)</strong>
            </div>
            <div className="toolbar">
              <button
                type="button"
                className="btn btnSm"
                onClick={async () => {
                  setErr('');
                  setMsg('');
                  try {
                    const res = await api.testStorageConnection(
                      storageProvider === 'r2' ? 'r2' : 's3',
                    );
                    setMsg(res.detail);
                  } catch (e2) {
                    setErr(e2 instanceof Error ? e2.message : 'S3 connection failed.');
                  }
                }}
              >
                <CheckCircle2 size={14} /> Test S3 Connection
              </button>
              <button type="submit" className="btn btnPrimary btnSm">
                <Save size={14} /> Save Storage
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="st-prov">Active Storage Provider</label>
              <select
                id="st-prov"
                className="select"
                value={storageProvider}
                onChange={(e) => setStorageProvider(e.target.value as 'local' | 's3' | 'r2')}
              >
                <option value="local">Local Self-Hosted</option>
                <option value="s3">S3 / Self-Hosted S3 (MinIO, Garage, B2, AWS)</option>
                <option value="r2">Cloudflare R2</option>
              </select>
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="st-ep">S3 Endpoint URL (blank for AWS)</label>
              <input
                id="st-ep"
                className="input"
                value={s3Endpoint}
                onChange={(e) => setS3Endpoint(e.target.value)}
                placeholder="https://s3.yourdomain.com or http://minio:9000"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="st-bkt">S3 Bucket Name</label>
              <input
                id="st-bkt"
                className="input"
                value={s3Bucket}
                onChange={(e) => setS3Bucket(e.target.value)}
                placeholder="docs-media"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="st-reg">Region</label>
              <input
                id="st-reg"
                className="input"
                value={s3Region}
                onChange={(e) => setS3Region(e.target.value)}
                placeholder="us-east-1"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="st-ak">
                Access Key ID {s3HasCreds ? '(Saved — leave blank to keep)' : ''}
              </label>
              <input
                id="st-ak"
                className="input"
                value={s3AccessKey}
                onChange={(e) => setS3AccessKey(e.target.value)}
                placeholder="minioadmin / AKIA..."
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="st-sk">
                Secret Access Key {s3HasCreds ? '(Saved — leave blank to keep)' : ''}
              </label>
              <input
                id="st-sk"
                type="password"
                className="input"
                value={s3SecretKey}
                onChange={(e) => setS3SecretKey(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div className="fieldGroup" style={{gridColumn: '1 / -1'}}>
              <label className="fieldLabel" htmlFor="st-pub">Public Media Base URL</label>
              <input
                id="st-pub"
                className="input"
                value={s3PublicUrl}
                onChange={(e) => setS3PublicUrl(e.target.value)}
                placeholder="https://s3.yourdomain.com/docs-media"
              />
            </div>
          </div>
          <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem'}}>
            <input
              type="checkbox"
              checked={s3ForcePath}
              onChange={(e) => setS3ForcePath(e.target.checked)}
            />
            Force Path-Style URLs (Required for MinIO, Garage, SeaweedFS, RustFS)
          </label>
        </form>
      )}

      {/* #4 Git Auto-Commit & Pull Sync */}
      {(mode === 'all' || mode === 'integrations') && user.role === 'admin' && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr('');
            setMsg('');
            try {
              await api.saveGitConfig({
                enabled: gitEnabled,
                repoUrl: gitRepoUrl,
                branch: gitBranch,
                ...(gitToken.trim() ? {token: gitToken.trim()} : {}),
                authorName: gitAuthorName,
                authorEmail: gitAuthorEmail,
              });
              setGitToken('');
              setMsg('Git sync settings saved.');
              await loadAll();
            } catch (e2) {
              setErr(e2 instanceof Error ? e2.message : 'Failed to save Git settings.');
            }
          }}
        >
          <div className="rowBetween">
            <div className="toolbar">
              <GitBranch size={16} />
              <strong>Git Sync for docs/ (GitHub, Gitea, Forgejo)</strong>
            </div>
            <div className="toolbar">
              <button
                type="button"
                className="btn btnSm"
                disabled={gitBusy}
                onClick={async () => {
                  setGitBusy(true);
                  setErr('');
                  setMsg('');
                  try {
                    const res = await api.gitPullNow();
                    setMsg(res.detail);
                  } catch (e2) {
                    setErr(e2 instanceof Error ? e2.message : 'Git pull failed.');
                  } finally {
                    setGitBusy(false);
                  }
                }}
              >
                <RefreshCw size={13} /> Pull Docs
              </button>
              <button
                type="button"
                className="btn btnSm"
                disabled={gitBusy}
                onClick={async () => {
                  setGitBusy(true);
                  setErr('');
                  setMsg('');
                  try {
                    const res = await api.gitPushNow();
                    setMsg(res.detail);
                  } catch (e2) {
                    setErr(e2 instanceof Error ? e2.message : 'Git push failed.');
                  } finally {
                    setGitBusy(false);
                  }
                }}
              >
                <UploadCloud size={13} /> Commit &amp; Push Now
              </button>
              <button type="submit" className="btn btnPrimary btnSm">
                <Save size={14} /> Save Git
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="git-url">HTTPS Repository URL</label>
              <input
                id="git-url"
                className="input"
                value={gitRepoUrl}
                onChange={(e) => setGitRepoUrl(e.target.value)}
                placeholder="https://github.com/you/docs-content.git"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="git-br">Branch</label>
              <input
                id="git-br"
                className="input"
                value={gitBranch}
                onChange={(e) => setGitBranch(e.target.value)}
                placeholder="main"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="git-tok">
                Personal Access Token {gitHasToken ? '(Saved — leave blank to keep)' : ''}
              </label>
              <input
                id="git-tok"
                type="password"
                className="input"
                value={gitToken}
                onChange={(e) => setGitToken(e.target.value)}
                placeholder="ghp_..."
              />
            </div>
          </div>
          <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem'}}>
            <input
              type="checkbox"
              checked={gitEnabled}
              onChange={(e) => setGitEnabled(e.target.checked)}
            />
            Enable Git Sync
          </label>
        </form>
      )}

      {/* #8 AI Writing & SEO Assistant */}
      {(mode === 'all' || mode === 'integrations') && user.role === 'admin' && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr('');
            setMsg('');
            try {
              await api.saveAiConfig({
                enabled: aiEnabled,
                provider: aiProvider,
                baseUrl: aiBaseUrl,
                model: aiModel,
                ...(aiApiKey.trim() ? {apiKey: aiApiKey.trim()} : {}),
              });
              setAiApiKey('');
              setMsg('AI Writing Assistant settings saved.');
              await loadAll();
            } catch (e2) {
              setErr(e2 instanceof Error ? e2.message : 'Failed to save AI settings.');
            }
          }}
        >
          <div className="rowBetween">
            <div className="toolbar">
              <Bot size={16} />
              <strong>AI Writing &amp; SEO Assistant (Self-Hosted Ollama or OpenAI-Compatible)</strong>
            </div>
            <button type="submit" className="btn btnPrimary btnSm">
              <Save size={14} /> Save AI Config
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ai-prov">Provider</label>
              <select
                id="ai-prov"
                className="select"
                value={aiProvider}
                onChange={(e) => setAiProvider(e.target.value as 'ollama' | 'openai')}
              >
                <option value="ollama">Ollama (Self-Hosted)</option>
                <option value="openai">OpenAI / vLLM / OpenRouter Compatible</option>
              </select>
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ai-url">Endpoint Base URL</label>
              <input
                id="ai-url"
                className="input"
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="http://ollama:11434 or https://api.openai.com/v1"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ai-mod">Model Name</label>
              <input
                id="ai-mod"
                className="input"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="llama3.2 or gpt-4o-mini"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ai-key">
                API Key (Optional for Ollama) {aiHasKey ? '(Saved)' : ''}
              </label>
              <input
                id="ai-key"
                type="password"
                className="input"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder="sk-..."
              />
            </div>
          </div>
          <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem'}}>
            <input
              type="checkbox"
              checked={aiEnabled}
              onChange={(e) => setAiEnabled(e.target.checked)}
            />
            Enable AI Assist Menu inside Tiptap Editor
          </label>
        </form>
      )}
    </div>
  );
}
