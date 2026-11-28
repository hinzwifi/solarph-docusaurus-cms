import React, {useMemo, useRef, useState} from 'react';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import {
  Bold,
  Code2,
  Eye,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  MessageSquare,
  Save,
  Send,
  Table,
  X,
} from 'lucide-react';
import {Marked} from 'marked';
import {
  api,
  type ContentType,
  type MediaItem,
  type Post,
  type User,
} from '../api/client';

const marked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    code({text, lang}) {
      const language = lang && hljs.getLanguage(lang) ? lang : 'plaintext';
      const highlighted = hljs.highlight(text, {language}).value;
      return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`;
    },
  },
});

interface Props {
  post: Post | null;
  contentTypes: ContentType[];
  user: User;
  onSaved: () => void;
  onClose: () => void;
}

export default function VisualEditor({
  post,
  contentTypes,
  user,
  onSaved,
  onClose,
}: Props) {
  const [title, setTitle] = useState(post?.title || '');
  const [slug, setSlug] = useState(post?.slug || '');
  const [contentTypeId, setContentTypeId] = useState<number>(
    post?.content_type_id || contentTypes[0]?.id || 1,
  );
  const [excerpt, setExcerpt] = useState(post?.excerpt || '');
  const [bodyMdx, setBodyMdx] = useState(post?.body_mdx || '# New Guide\n\nStart writing here...');
  const [frontmatterJson, setFrontmatterJson] = useState(
    post?.frontmatter_json || '{\n  "sidebar_position": 1\n}',
  );
  const [status, setStatus] = useState<Post['status']>(
    post?.status || (user.role === 'contributor' ? 'draft' : 'published'),
  );
  const [commentsEnabled, setCommentsEnabled] = useState<boolean>(
    post ? Boolean(post.comments_enabled) : true,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [activeTab, setActiveTab] = useState<'split' | 'write' | 'preview'>('split');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const previewHtml = useMemo(() => {
    const raw = marked.parse(bodyMdx) as string;
    return DOMPurify.sanitize(raw);
  }, [bodyMdx]);

  function insertSnippet(before: string, after = '', placeholder = '') {
    const el = textareaRef.current;
    if (!el) {
      setBodyMdx((prev) => `${prev}\n${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = bodyMdx.slice(start, end) || placeholder;
    const next =
      bodyMdx.slice(0, start) + before + selected + after + bodyMdx.slice(end);
    setBodyMdx(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  }

  async function openMediaPicker() {
    setShowMediaPicker(true);
    try {
      const res = await api.listMedia();
      setMediaItems(res.media);
    } catch {
      // ignore
    }
  }

  function autoSlugFromTitle(val: string) {
    setTitle(val);
    if (!post) {
      const generated = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      setSlug(generated);
    }
  }

  async function handleSave(submitForReview = false) {
    setError('');
    if (!title.trim() || !slug.trim()) {
      setError('Title and slug are required.');
      return;
    }
    try {
      JSON.parse(frontmatterJson || '{}');
    } catch {
      setError('Frontmatter must be valid JSON.');
      return;
    }

    setSaving(true);
    try {
      const targetStatus =
        submitForReview
          ? 'pending_approval'
          : user.role === 'contributor' && status === 'published'
            ? 'pending_approval'
            : status;

      const payload = {
        content_type_id: contentTypeId,
        slug: slug.trim(),
        title: title.trim(),
        excerpt: excerpt.trim(),
        body_mdx: bodyMdx,
        frontmatter_json: frontmatterJson,
        status: targetStatus,
        comments_enabled: commentsEnabled,
      };

      if (post) {
        await api.updatePost(post.id, payload);
      } else {
        await api.createPost(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save post.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <div className="rowBetween">
        <h2 className="pageTitle">{post ? `Edit: ${post.title}` : 'Create New Post'}</h2>
        <div className="toolbar">
          <button
            type="button"
            className="btn btnSm"
            onClick={() => setActiveTab(activeTab === 'split' ? 'preview' : 'split')}
          >
            <Eye size={15} />
            {activeTab === 'split' ? 'Full Preview' : 'Split View'}
          </button>
          <button type="button" className="btn btnSm" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>
      </div>

      {error && <div className="alertError">{error}</div>}
      {post?.review_notes && (
        <div className="alertError">
          <strong>Reviewer Notes:</strong> {post.review_notes}
        </div>
      )}

      <div className="panel stack">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="ed-title">Title</label>
            <input
              id="ed-title"
              className="input"
              value={title}
              onChange={(e) => autoSlugFromTitle(e.target.value)}
              placeholder="e.g. Net Metering Checklist"
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="ed-slug">Slug</label>
            <input
              id="ed-slug"
              className="input"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="net-metering-checklist"
            />
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="ed-type">Content Type</label>
            <select
              id="ed-type"
              className="select"
              value={contentTypeId}
              onChange={(e) => setContentTypeId(Number(e.target.value))}
            >
              {contentTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.name}
                </option>
              ))}
            </select>
          </div>
          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="ed-status">Status</label>
            <select
              id="ed-status"
              className="select"
              value={status}
              onChange={(e) => setStatus(e.target.value as Post['status'])}
            >
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending Approval</option>
              {user.role !== 'contributor' && (
                <>
                  <option value="scheduled">Scheduled</option>
                  <option value="published">Published (Sync to Docusaurus)</option>
                </>
              )}
            </select>
          </div>
        </div>

        <div className="rowBetween">
          <div className="fieldGroup" style={{flex: 1, minWidth: '240px'}}>
            <label className="fieldLabel" htmlFor="ed-excerpt">Excerpt</label>
            <input
              id="ed-excerpt"
              className="input"
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Short summary for search and cards"
            />
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontWeight: 600,
              fontSize: '0.88rem',
              cursor: 'pointer',
              paddingTop: '1.1rem',
            }}
          >
            <input
              type="checkbox"
              checked={commentsEnabled}
              onChange={(e) => setCommentsEnabled(e.target.checked)}
            />
            <MessageSquare size={15} />
            Enable Comments on this Post
          </label>
        </div>
      </div>

      <div
        className={activeTab === 'split' ? 'editorSplit' : 'stack'}
      >
        {activeTab !== 'preview' && (
          <div className="editorPane">
            <div className="editorToolbar">
              <button
                type="button"
                className="btn btnSm"
                title="Heading 2"
                onClick={() => insertSnippet('## ', '', 'Section Heading')}
              >
                <Heading2 size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Heading 3"
                onClick={() => insertSnippet('### ', '', 'Subsection')}
              >
                <Heading3 size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Bold"
                onClick={() => insertSnippet('**', '**', 'bold text')}
              >
                <Bold size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Italic"
                onClick={() => insertSnippet('_', '_', 'italic text')}
              >
                <Italic size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Code Block"
                onClick={() => insertSnippet('\n```ts\n', '\n```\n', 'const powerKw = 6.0;')}
              >
                <Code2 size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Table"
                onClick={() =>
                  insertSnippet(
                    '\n| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |\n',
                  )
                }
              >
                <Table size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Link"
                onClick={() => insertSnippet('[', '](https://example.com)', 'link text')}
              >
                <Link2 size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Insert Media"
                onClick={openMediaPicker}
              >
                <ImageIcon size={14} /> Media
              </button>
            </div>
            <textarea
              ref={textareaRef}
              className="codeTextarea"
              value={bodyMdx}
              onChange={(e) => setBodyMdx(e.target.value)}
              spellCheck={false}
              aria-label="Markdown and MDX editor"
            />
          </div>
        )}

        <div className="editorPane">
          <div className="editorToolbar">
            <span style={{fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)'}}>
              Live Rendered Preview (Syntax Highlighted)
            </span>
          </div>
          <div
            className="previewPane"
            dangerouslySetInnerHTML={{__html: previewHtml}}
          />
        </div>
      </div>

      <div className="panel fieldGroup">
        <label className="fieldLabel" htmlFor="ed-fm">
          Docusaurus Frontmatter (JSON)
        </label>
        <textarea
          id="ed-fm"
          className="textarea"
          style={{fontFamily: 'var(--font-mono)', minHeight: '76px'}}
          value={frontmatterJson}
          onChange={(e) => setFrontmatterJson(e.target.value)}
        />
      </div>

      {showMediaPicker && (
        <div className="panel stack">
          <div className="rowBetween">
            <strong>Insert from Media Library</strong>
            <button
              type="button"
              className="btn btnSm"
              onClick={() => setShowMediaPicker(false)}
            >
              Close
            </button>
          </div>
          {mediaItems.length === 0 ? (
            <p style={{margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem'}}>
              No media uploaded yet. Upload files in the Media Manager tab first.
            </p>
          ) : (
            <div className="mediaGrid">
              {mediaItems.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="btn"
                  style={{flexDirection: 'column', alignItems: 'stretch', padding: '0.5rem'}}
                  onClick={() => {
                    insertSnippet(`![${m.alt_text || m.original_name}](${m.url})`);
                    setShowMediaPicker(false);
                  }}
                >
                  <span style={{fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                    {m.original_name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rowBetween">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <div className="toolbar">
          {user.role === 'contributor' ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={() => handleSave(false)}
              >
                <Save size={15} /> Save Draft
              </button>
              <button
                type="button"
                className="btn btnPrimary"
                disabled={saving}
                onClick={() => handleSave(true)}
              >
                <Send size={15} /> Submit for Approval
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btnPrimary"
              disabled={saving}
              onClick={() => handleSave(false)}
            >
              <Save size={15} /> {saving ? 'Saving...' : 'Save & Sync'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
