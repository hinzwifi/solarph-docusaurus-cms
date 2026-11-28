import React, {useRef, useState} from 'react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';
import {EditorContent, useEditor} from '@tiptap/react';
import {common, createLowlight} from 'lowlight';
import {Markdown} from 'tiptap-markdown';
import {
  Bold,
  Code2,
  FileCode,
  Heading2,
  Heading3,
  History,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Quote,
  Redo2,
  RotateCcw,
  Save,
  Send,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  type ContentType,
  type MediaItem,
  type Post,
  type PostRevision,
  type User,
} from '../api/client';
import DiffViewer from './DiffViewer';

const lowlight = createLowlight(common);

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
  const [bodyMdx, setBodyMdx] = useState(
    post?.body_mdx || '# New Guide\n\nStart writing here...',
  );
  const [frontmatterJson, setFrontmatterJson] = useState(
    post?.frontmatter_json || '{\n  "sidebar_position": 1\n}',
  );
  const [status, setStatus] = useState<Post['status']>(
    post?.status || (user.role === 'contributor' ? 'draft' : 'published'),
  );
  const [commentsEnabled, setCommentsEnabled] = useState<boolean>(
    post ? Boolean(post.comments_enabled) : true,
  );
  const [editorMode, setEditorMode] = useState<'visual' | 'markdown'>('visual');
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [revisions, setRevisions] = useState<PostRevision[]>([]);
  const [selectedRev, setSelectedRev] = useState<PostRevision | null>(null);

  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);

  async function uploadAndInsertImages(files: File[]) {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    setError('');
    setUploadingImage(true);
    try {
      const res = await api.uploadMedia(imageFiles);
      for (const item of res.media) {
        if (editor && editorMode === 'visual') {
          editor
            .chain()
            .focus()
            .setImage({
              src: item.url,
              alt: item.alt_text || item.original_name,
            })
            .run();
        } else {
          setBodyMdx(
            (prev) => `${prev}\n\n![${item.alt_text || item.original_name}](${item.url})\n`,
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      CodeBlockLowlight.configure({
        lowlight,
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
      Link.configure({
        openOnClick: false,
      }),
      Placeholder.configure({
        placeholder:
          'Write your guide here… Paste or drag images anywhere between paragraphs.',
      }),
      Markdown.configure({
        html: true,
        transformPastedText: true,
        transformCopiedText: true,
      }),
    ],
    content: bodyMdx,
    editorProps: {
      handleDrop(_view, event) {
        const files = Array.from(event.dataTransfer?.files || []);
        if (files.some((f) => f.type.startsWith('image/'))) {
          event.preventDefault();
          void uploadAndInsertImages(files);
          return true;
        }
        return false;
      },
      handlePaste(_view, event) {
        const files = Array.from(event.clipboardData?.files || []);
        if (files.some((f) => f.type.startsWith('image/'))) {
          event.preventDefault();
          void uploadAndInsertImages(files);
          return true;
        }
        return false;
      },
    },
    onUpdate({editor: ed}) {
      const storage = ed.storage as unknown as {
        markdown?: {getMarkdown: () => string};
      };
      if (storage.markdown?.getMarkdown) {
        setBodyMdx(storage.markdown.getMarkdown());
      }
    },
  });

  function switchEditorMode(next: 'visual' | 'markdown') {
    if (next === editorMode) return;
    if (next === 'visual' && editor) {
      editor.commands.setContent(bodyMdx);
    }
    setEditorMode(next);
  }

  async function openHistory() {
    if (!post) return;
    if (showHistory) {
      setShowHistory(false);
      return;
    }
    setShowHistory(true);
    try {
      const res = await api.listRevisions(post.id);
      setRevisions(res.revisions);
      setSelectedRev(res.revisions[0] || null);
    } catch {
      // ignore
    }
  }

  async function handleRestoreRevision(rev: PostRevision) {
    if (!post) return;
    if (!window.confirm(`Restore revision #${rev.id} (${rev.edit_summary})?`)) return;
    try {
      const res = await api.restoreRevision(post.id, rev.id);
      setTitle(res.post.title);
      setExcerpt(res.post.excerpt);
      setBodyMdx(res.post.body_mdx);
      setFrontmatterJson(res.post.frontmatter_json);
      if (editor) {
        editor.commands.setContent(res.post.body_mdx);
      }
      setShowHistory(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    }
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

  function insertFromLibrary(item: MediaItem) {
    if (editor && editorMode === 'visual' && item.mime_type.startsWith('image/')) {
      editor
        .chain()
        .focus()
        .setImage({src: item.url, alt: item.alt_text || item.original_name})
        .run();
    } else {
      const md = item.mime_type.startsWith('image/')
        ? `![${item.alt_text || item.original_name}](${item.url})`
        : `[${item.original_name}](${item.url})`;
      if (editor && editorMode === 'visual') {
        editor.chain().focus().insertContent(md).run();
      } else {
        setBodyMdx((prev) => `${prev}\n\n${md}\n`);
      }
    }
    setShowMediaPicker(false);
  }

  function insertLink() {
    if (!editor) return;
    const prevUrl = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Enter URL:', prevUrl || 'https://');
    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().setLink({href: url.trim()}).run();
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

    let latestMarkdown = bodyMdx;
    if (editor && editorMode === 'visual') {
      const storage = editor.storage as unknown as {
        markdown?: {getMarkdown: () => string};
      };
      if (storage.markdown?.getMarkdown) {
        latestMarkdown = storage.markdown.getMarkdown();
      }
    }

    setSaving(true);
    try {
      const targetStatus = submitForReview
        ? 'pending_approval'
        : user.role === 'contributor' && status === 'published'
          ? 'pending_approval'
          : status;

      const payload = {
        content_type_id: contentTypeId,
        slug: slug.trim(),
        title: title.trim(),
        excerpt: excerpt.trim(),
        body_mdx: latestMarkdown,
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
        <h2 className="pageTitle">
          {post ? `Edit: ${post.title}` : 'Create New Post'}
        </h2>
        <div className="toolbar">
          <button
            type="button"
            className={`btn btnSm ${editorMode === 'visual' ? 'btnPrimary' : ''}`}
            onClick={() => switchEditorMode('visual')}
          >
            Visual (Tiptap)
          </button>
          <button
            type="button"
            className={`btn btnSm ${editorMode === 'markdown' ? 'btnPrimary' : ''}`}
            onClick={() => switchEditorMode('markdown')}
          >
            <FileCode size={14} /> Raw MDX
          </button>
          {post && (
            <button
              type="button"
              className={`btn btnSm ${showHistory ? 'btnPrimary' : ''}`}
              onClick={() => void openHistory()}
            >
              <History size={14} /> History
            </button>
          )}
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

      <div className="editorPane">
        <div className="editorToolbar">
          {editorMode === 'visual' && editor && (
            <>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('heading', {level: 2}) ? 'toolbarBtnActive' : ''}`}
                title="Heading 2"
                onClick={() => editor.chain().focus().toggleHeading({level: 2}).run()}
              >
                <Heading2 size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('heading', {level: 3}) ? 'toolbarBtnActive' : ''}`}
                title="Heading 3"
                onClick={() => editor.chain().focus().toggleHeading({level: 3}).run()}
              >
                <Heading3 size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('bold') ? 'toolbarBtnActive' : ''}`}
                title="Bold"
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('italic') ? 'toolbarBtnActive' : ''}`}
                title="Italic"
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('bulletList') ? 'toolbarBtnActive' : ''}`}
                title="Bullet List"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              >
                <List size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('orderedList') ? 'toolbarBtnActive' : ''}`}
                title="Ordered List"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('blockquote') ? 'toolbarBtnActive' : ''}`}
                title="Quote"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('codeBlock') ? 'toolbarBtnActive' : ''}`}
                title="Syntax Highlighted Code Block"
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              >
                <Code2 size={14} />
              </button>
              <button
                type="button"
                className={`btn btnSm ${editor.isActive('link') ? 'toolbarBtnActive' : ''}`}
                title="Insert Link"
                onClick={insertLink}
              >
                <Link2 size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Undo"
                onClick={() => editor.chain().focus().undo().run()}
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Redo"
                onClick={() => editor.chain().focus().redo().run()}
              >
                <Redo2 size={14} />
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btnSm"
            disabled={uploadingImage}
            title="Upload & Insert Picture at Cursor"
            onClick={() => inlineImageInputRef.current?.click()}
          >
            <Upload size={14} /> {uploadingImage ? 'Uploading...' : 'Upload Image'}
          </button>
          <button
            type="button"
            className="btn btnSm"
            title="Insert Picture from Media Library"
            onClick={() => void openMediaPicker()}
          >
            <ImageIcon size={14} /> Media Library
          </button>

          <input
            ref={inlineImageInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = '';
              void uploadAndInsertImages(files);
            }}
          />
        </div>

        {editorMode === 'visual' ? (
          <div className="tiptapSurface">
            <EditorContent editor={editor} />
          </div>
        ) : (
          <textarea
            className="codeTextarea"
            value={bodyMdx}
            onChange={(e) => setBodyMdx(e.target.value)}
            spellCheck={false}
            aria-label="Raw Markdown and MDX editor"
          />
        )}
      </div>

      {showHistory && post && (
        <div className="panel stack">
          <div className="rowBetween">
            <strong>Revision History ({revisions.length})</strong>
            <button
              type="button"
              className="btn btnSm"
              onClick={() => setShowHistory(false)}
            >
              Close
            </button>
          </div>
          {revisions.length === 0 ? (
            <p style={{margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem'}}>
              No saved revisions yet.
            </p>
          ) : (
            <>
              <div className="toolbar">
                {revisions.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`btn btnSm ${selectedRev?.id === r.id ? 'btnPrimary' : ''}`}
                    onClick={() => setSelectedRev(r)}
                  >
                    #{r.id} · {r.edited_by_username || 'system'} ({r.created_at.slice(5, 16)})
                  </button>
                ))}
              </div>
              {selectedRev && (
                <>
                  <div className="rowBetween" style={{fontSize: '0.84rem'}}>
                    <span>
                      <strong>{selectedRev.edit_summary}</strong> — {selectedRev.status}
                    </span>
                    {user.role !== 'contributor' && (
                      <button
                        type="button"
                        className="btn btnPrimary btnSm"
                        onClick={() => void handleRestoreRevision(selectedRev)}
                      >
                        <RotateCcw size={13} /> Restore This Version
                      </button>
                    )}
                  </div>
                  <DiffViewer
                    beforeLabel={`Revision #${selectedRev.id}`}
                    afterLabel="Current Editor"
                    beforeText={selectedRev.body_mdx}
                    afterText={bodyMdx}
                  />
                </>
              )}
            </>
          )}
        </div>
      )}

      {showMediaPicker && (
        <div className="panel stack">
          <div className="rowBetween">
            <strong>Insert Picture or File Inline at Cursor</strong>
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
              No media uploaded yet. Click Upload Image above or add files in Media Manager.
            </p>
          ) : (
            <div className="mediaGrid">
              {mediaItems.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="btn"
                  style={{flexDirection: 'column', alignItems: 'stretch', padding: '0.45rem'}}
                  onClick={() => insertFromLibrary(m)}
                >
                  {m.mime_type.startsWith('image/') && (
                    <img
                      src={m.url}
                      alt={m.alt_text || m.original_name}
                      style={{
                        height: '84px',
                        width: '100%',
                        objectFit: 'cover',
                        borderRadius: '4px',
                      }}
                    />
                  )}
                  <span style={{fontSize: '0.78rem', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                    {m.original_name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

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
                onClick={() => void handleSave(false)}
              >
                <Save size={15} /> Save Draft
              </button>
              <button
                type="button"
                className="btn btnPrimary"
                disabled={saving}
                onClick={() => void handleSave(true)}
              >
                <Send size={15} /> Submit for Approval
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btnPrimary"
              disabled={saving}
              onClick={() => void handleSave(false)}
            >
              <Save size={15} /> {saving ? 'Saving...' : 'Save & Sync'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
