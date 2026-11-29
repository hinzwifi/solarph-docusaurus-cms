import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  Copy,
  FileText,
  HardDrive,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {api, type MediaItem, type User} from '../api/client';

interface Props {
  user: User;
}

export default function MediaPage({user}: Props) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [storageInfo, setStorageInfo] = useState<{
    active: string;
    configured: Record<string, boolean>;
  }>({active: 'local', configured: {local: true, s3: false, r2: false}});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [providerFilter, setProviderFilter] = useState('');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [uploadProvider, setUploadProvider] = useState('local');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function load() {
    try {
      if (unusedOnly && user.role !== 'contributor') {
        const res = await api.listUnusedMedia();
        setItems(res.unused);
        return;
      }
      const params = new URLSearchParams();
      if (providerFilter) params.set('provider', providerFilter);
      const res = await api.listMedia(params);
      setItems(res.media);
      setStorageInfo(res.storage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load media.');
    }
  }

  useEffect(() => {
    void load();
  }, [providerFilter, unusedOnly]);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setUploading(true);
    try {
      await api.uploadMedia(Array.from(fileList), uploadProvider);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    setError('');
    try {
      await api.bulkDeleteMedia(selectedIds);
      setSelectedIds([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  function copyMarkdown(item: MediaItem) {
    const md = `![${item.alt_text || item.original_name}](${item.url})`;
    void navigator.clipboard?.writeText(md);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="stack">
      {error && <div className="alertError">{error}</div>}

      <div className="panel stack">
        <div className="rowBetween">
          <div className="toolbar">
            <HardDrive size={16} />
            <strong>Storage Target:</strong>
            <select
              className="select"
              style={{width: 'auto'}}
              value={uploadProvider}
              onChange={(e) => setUploadProvider(e.target.value)}
            >
              <option value="local">Local Self-Hosted (Active)</option>
              <option value="s3" disabled={!storageInfo.configured.s3}>
                S3 / Self-Hosted S3 (MinIO, Garage, AWS){' '}
                {storageInfo.configured.s3 ? '(Configured)' : '(Set S3_* in .env)'}
              </option>
              <option value="r2" disabled={!storageInfo.configured.r2}>
                Cloudflare R2 {storageInfo.configured.r2 ? '(Configured)' : '(Set R2_* in .env)'}
              </option>
            </select>
          </div>

          <div className="toolbar">
            <select
              className="select"
              style={{width: 'auto'}}
              value={providerFilter}
              onChange={(e) => {
                setUnusedOnly(false);
                setProviderFilter(e.target.value);
              }}
            >
              <option value="">All Storage Providers</option>
              <option value="local">Local</option>
              <option value="s3">AWS S3</option>
              <option value="r2">Cloudflare R2</option>
            </select>
            {user.role !== 'contributor' && (
              <button
                type="button"
                className={`btn btnSm ${unusedOnly ? 'btnPrimary' : ''}`}
                onClick={() => {
                  setSelectedIds([]);
                  setUnusedOnly((v) => !v);
                }}
              >
                {unusedOnly ? 'Showing Unused Only' : 'Find Unused Media'}
              </button>
            )}
            {user.role !== 'contributor' && unusedOnly && items.length > 0 && (
              <button
                type="button"
                className="btn btnSm"
                onClick={() => setSelectedIds(items.map((i) => i.id))}
              >
                Select All Unused ({items.length})
              </button>
            )}
            {user.role !== 'contributor' && selectedIds.length > 0 && (
              <button
                type="button"
                className="btn btnDanger btnSm"
                onClick={handleBulkDelete}
              >
                <Trash2 size={14} /> Delete Selected ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        <div
          className={`dropzone ${dragging ? 'dropzoneActive' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
        >
          <UploadCloud size={28} style={{marginBottom: '0.4rem', color: 'var(--accent)'}} />
          <div style={{fontWeight: 600}}>
            {uploading
              ? 'Uploading files...'
              : 'Drag and drop files here, or click to browse'}
          </div>
          <div style={{fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem'}}>
            Supports multi-file upload (PNG, JPG, WebP, SVG, PDF, MP4 — max 10 MB each)
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </div>
      </div>

      {items.length === 0 ? (
        <div className="panel" style={{textAlign: 'center', color: 'var(--text-muted)'}}>
          No media files uploaded yet. Drop images or PDFs above to get started.
        </div>
      ) : (
        <div className="mediaGrid">
          {items.map((item) => {
            const selected = selectedIds.includes(item.id);
            const isImage = item.mime_type.startsWith('image/');
            return (
              <div
                key={item.id}
                className={`mediaCard ${selected ? 'mediaCardSelected' : ''}`}
              >
                <div className="mediaThumb">
                  {isImage ? (
                    <img
                      src={item.thumb_url || item.url}
                      alt={item.alt_text || item.original_name}
                      loading="lazy"
                    />
                  ) : (
                    <FileText size={32} color="var(--text-muted)" />
                  )}
                </div>
                <div style={{padding: '0.65rem', display: 'flex', flexDirection: 'column', gap: '0.45rem'}}>
                  <div className="rowBetween">
                    <label style={{display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600, overflow: 'hidden'}}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelect(item.id)}
                      />
                      <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                        {item.original_name}
                      </span>
                    </label>
                  </div>
                  <div className="rowBetween" style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>
                    <span>{item.storage_provider.toUpperCase()}</span>
                    <span className="num">{Math.max(1, Math.round(item.size_bytes / 1024))} KB</span>
                  </div>
                  <button
                    type="button"
                    className="btn btnSm"
                    onClick={() => copyMarkdown(item)}
                  >
                    {copiedId === item.id ? <Check size={13} /> : <Copy size={13} />}
                    {copiedId === item.id ? 'Copied MDX' : 'Copy MDX Link'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
