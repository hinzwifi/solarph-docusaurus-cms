import React, {useEffect, useMemo, useRef, useState} from 'react';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import {Table} from '@tiptap/extension-table';
import {TableCell} from '@tiptap/extension-table-cell';
import {TableHeader} from '@tiptap/extension-table-header';
import {TableRow} from '@tiptap/extension-table-row';
import StarterKit from '@tiptap/starter-kit';
import {EditorContent, useEditor} from '@tiptap/react';
import {common, createLowlight} from 'lowlight';
import {Markdown} from 'tiptap-markdown';
import {
  AlertTriangle,
  Bold,
  BookTemplate,
  Code2,
  Columns2,
  FileCode,
  GitBranch,
  History,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Quote,
  Radio,
  Redo2,
  RotateCcw,
  Save,
  Send,
  Share2,
  Slash,
  Table as TableIcon,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  type ContentType,
  type GlossaryItem,
  type MediaItem,
  type Post,
  type PostRevision,
  type PostTemplate,
  type SnippetItem,
  type User,
  type WatcherItem,
} from '../api/client';
import DiffViewer from './DiffViewer';
import LiveMdxPreview from './LiveMdxPreview';

const lowlight = createLowlight(common);

const WIDGET_TAG_MAP: Record<string, string> = {
  livecounter: 'LiveCounter',
  livecountergrid: 'LiveCounterGrid',
  liveticker: 'LiveTicker',
  livecountertable: 'LiveCounterTable',
  solarsizer: 'SolarSizer',
  paybackcalculator: 'PaybackCalculator',
  applianceloadcalc: 'ApplianceLoadCalc',
  glossaryterm: 'GlossaryTerm',
};

function normalizeMdxWidgets(md: string): string {
  // Unescape tiptap-markdown escaped widget tags (&lt;LiveCounter ... /&gt; or \<LiveCounter ... /\>)
  let out = md.replace(
    /(?:&lt;|\\?<)(\/?)(livecountertable|livecountergrid|livecounter|liveticker|solarsizer|paybackcalculator|applianceloadcalc|glossaryterm)([^&>\n]*?)(?:\/?)(?:&gt;|\\?>)(?:\s*(?:&lt;|\\?<)\/\2(?:&gt;|\\?>))?/gi,
    (_full, closing: string, rawTag: string, rawAttrs: string) => {
      if (closing) return '';
      const properTag = WIDGET_TAG_MAP[rawTag.toLowerCase()] || rawTag;
      const cleanAttrs = rawAttrs
        .replace(/&quot;/g, '"')
        .replace(/\bshowhistory(?:=["'][^"']*["'])?/gi, 'showHistory')
        .replace(/\bcompact(?:=["'][^"']*["'])?/gi, 'compact')
        .replace(/\bshowcalculator(?:=["'][^"']*["'])?/gi, 'showCalculator')
        .replace(/\bwatcherid=/gi, 'watcherId=')
        .replace(/\s+/g, ' ')
        .trim();
      return cleanAttrs ? `<${properTag} ${cleanAttrs} />` : `<${properTag} />`;
    },
  );
  // Collapse any accidental trailing closing tags
  out = out.replace(
    /<\/(LiveCounter|LiveCounterGrid|LiveTicker|LiveCounterTable|SolarSizer|PaybackCalculator|ApplianceLoadCalc|GlossaryTerm)>/gi,
    '',
  );
  // Strip Tiptap v3 HTML <colgroup><col> blocks and inline string style="..." attrs that break MDX v3 JSX
  out = out.replace(/<colgroup\b[^>]*>[\s\S]*?<\/colgroup>/gi, '');
  out = out.replace(/<col\b([^>]*?)(?<!\/)>/gi, '<col$1 />');
  out = out.replace(/(<(?:table|thead|tbody|tr|th|td|p|div|span)\b[^>]*?)\s+style=(?:"[^"]*"|'[^']*')/gi, '$1');
  out = out.replace(/(<(?:th|td)\b[^>]*?)\s+colspan=/gi, '$1 colSpan=');
  out = out.replace(/(<(?:th|td)\b[^>]*?)\s+rowspan=/gi, '$1 rowSpan=');
  return out;
}

function collapseTableBlankLines(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const prev = out[out.length - 1] ?? '';
    const next = lines[i + 1] ?? '';
    if (
      cur.trim() === '' &&
      prev.trim().startsWith('|') &&
      prev.trim().endsWith('|') &&
      next.trim().startsWith('|') &&
      next.trim().endsWith('|')
    ) {
      continue;
    }
    out.push(cur);
  }
  return out.join('\n');
}

function escapeWidgetsForTiptap(md: string): string {
  // Collapse blank lines inside GFM tables so Tiptap parses them as visual editable tables,
  // and escape PascalCase MDX widget tags so ProseMirror preserves them across edit/save cycles.
  return collapseTableBlankLines(normalizeMdxWidgets(md)).replace(
    /<(LiveCounterTable|LiveCounterGrid|LiveCounter|LiveTicker|SolarSizer|PaybackCalculator|ApplianceLoadCalc|GlossaryTerm)([^>\n]*?)\/>/g,
    (_m, tag: string, attrs: string) => `&lt;${tag}${attrs}/&gt;`,
  );
}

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
  const [showPageOptions, setShowPageOptions] = useState(false);

  const parsedFm = useMemo<Record<string, unknown>>(() => {
    try {
      return JSON.parse(frontmatterJson || '{}') as Record<string, unknown>;
    } catch {
      return {};
    }
  }, [frontmatterJson]);

  function updateFrontmatterField(key: string, value: unknown) {
    const next: Record<string, unknown> = {...parsedFm};
    if (
      value === '' ||
      value === undefined ||
      value === null ||
      (Array.isArray(value) && value.length === 0)
    ) {
      delete next[key];
    } else {
      next[key] = value;
    }
    setFrontmatterJson(JSON.stringify(next, null, 2));
  }
  const [status, setStatus] = useState<Post['status']>(
    post?.status || (user.role === 'contributor' ? 'draft' : 'published'),
  );
  const [commentsEnabled, setCommentsEnabled] = useState<boolean>(
    post ? Boolean(post.comments_enabled) : true,
  );
  const [locale, setLocale] = useState<string>(post?.locale || 'en');
  const [aiLoading, setAiLoading] = useState(false);
  const [editorMode, setEditorMode] = useState<'visual' | 'split' | 'markdown'>('visual');
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [watchers, setWatchers] = useState<WatcherItem[]>([]);
  const [snippets, setSnippets] = useState<SnippetItem[]>([]);
  const [glossary, setGlossary] = useState<GlossaryItem[]>([]);
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [showDocLinkPicker, setShowDocLinkPicker] = useState(false);
  const [docLinkQuery, setDocLinkQuery] = useState('');
  const [showWidgetPicker, setShowWidgetPicker] = useState(false);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [revisions, setRevisions] = useState<PostRevision[]>([]);
  const [selectedRev, setSelectedRev] = useState<PostRevision | null>(null);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [templates, setTemplates] = useState<PostTemplate[]>([]);
  const [recoveredDraft, setRecoveredDraft] = useState<{
    title: string;
    body_mdx: string;
    savedAt: string;
  } | null>(null);
  const [previewNotice, setPreviewNotice] = useState('');
  const [mdxIssues, setMdxIssues] = useState<
    {line: number; severity: 'error' | 'warning'; message: string}[]
  >([]);
  const [validatingMdx, setValidatingMdx] = useState(false);
  const [showSeoPanel, setShowSeoPanel] = useState(false);
  const [schedulePublishAt, setSchedulePublishAt] = useState('');
  const [scheduleUnpublishAt, setScheduleUnpublishAt] = useState('');

  const draftStorageKey = `docscms_draft_${post?.id ?? 'new'}`;

  // #18 Live word count & reading time
  const readStats = useMemo(() => {
    const words = bodyMdx.trim().split(/\s+/).filter(Boolean).length;
    return {words, minutes: Math.max(1, Math.ceil(words / 200))};
  }, [bodyMdx]);

  // #2 Load localStorage draft recovery & #14 templates
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {title?: string; body_mdx?: string; savedAt?: string};
        if (parsed.body_mdx && parsed.body_mdx !== (post?.body_mdx || '')) {
          setRecoveredDraft({
            title: parsed.title || '',
            body_mdx: parsed.body_mdx,
            savedAt: parsed.savedAt || '',
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    api
      .listTemplates()
      .then((res) => setTemplates(res.templates))
      .catch(() => {});
    fetch('/api/public/watchers')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {watchers?: WatcherItem[]} | null) => {
        if (d?.watchers) setWatchers(d.watchers);
      })
      .catch(() => {});
    api.listSnippets().then((r) => setSnippets(r.snippets)).catch(() => {});
    api.listGlossary().then((r) => setGlossary(r.terms)).catch(() => {});
    api.listPosts().then((r) => setAllPosts(r.posts)).catch(() => {});
  }, [draftStorageKey]);

  const watcherGroups = useMemo(
    () => Array.from(new Set(watchers.map((w) => w.group_slug).filter(Boolean))),
    [watchers],
  );

  // #2 Auto-save draft to localStorage
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          draftStorageKey,
          JSON.stringify({title, body_mdx: bodyMdx, savedAt: new Date().toLocaleTimeString()}),
        );
      } catch {
        // ignore quota errors
      }
    }, 1500);
    return () => window.clearTimeout(t);
  }, [draftStorageKey, title, bodyMdx]);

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
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder:
          'Write your guide here… Type / for slash commands, or paste/drag images.',
      }),
      Markdown.configure({
        html: true,
        transformPastedText: true,
        transformCopiedText: true,
      }),
    ],
    content: escapeWidgetsForTiptap(bodyMdx),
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
        setBodyMdx(normalizeMdxWidgets(storage.markdown.getMarkdown()));
      }
      const {from} = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(Math.max(0, from - 2), from, '\n');
      if (textBefore === '/' || textBefore === '\n/') {
        setShowSlashMenu(true);
      } else if (showSlashMenu && !textBefore.endsWith('/')) {
        setShowSlashMenu(false);
      }
    },
  });

  function switchEditorMode(next: 'visual' | 'split' | 'markdown') {
    if (next === editorMode) return;
    if ((next === 'visual' || next === 'split') && editorMode === 'markdown' && editor) {
      editor.commands.setContent(escapeWidgetsForTiptap(bodyMdx));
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
        editor.commands.setContent(escapeWidgetsForTiptap(res.post.body_mdx));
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

  function insertMarkdownSnippet(snippet: string) {
    if (editor && (editorMode === 'visual' || editorMode === 'split')) {
      if (snippet.trim().startsWith('<Live')) {
        // Insert MDX widget as literal text paragraph so ProseMirror never mangles PascalCase JSX into lowercase HTML
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'paragraph',
            content: [{type: 'text', text: snippet.trim()}],
          })
          .run();
      } else {
        editor.chain().focus().insertContent(snippet).run();
      }
    } else {
      setBodyMdx((prev) => `${prev}\n\n${snippet}\n`);
    }
    setShowSlashMenu(false);
    setShowWidgetPicker(false);
  }

  function insertCallout(kind: 'tip' | 'warning' | 'danger') {
    const label = kind === 'tip' ? 'Tip' : kind === 'warning' ? 'Warning' : 'Danger';
    insertMarkdownSnippet(`:::${kind} ${label}\nWrite your ${kind} callout here.\n:::`);
  }

  function insertMermaidDiagram() {
    insertMarkdownSnippet(
      '```mermaid\nflowchart LR\n  Panels[Solar Panels] --> Inverter[Hybrid Inverter]\n  Inverter --> Battery[LiFePO4 Battery]\n  Inverter --> Home[Home Loads]\n```',
    );
  }

  async function handleShareDraftPreview() {
    if (!post) return;
    try {
      const res = await api.createPreviewToken(post.id);
      const fullUrl = `${window.location.origin}${res.previewUrl}`;
      await navigator.clipboard?.writeText(fullUrl);
      setPreviewNotice(`Shareable draft preview link copied: ${fullUrl}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create preview link.');
    }
  }

  async function handleAiAssist(task: 'excerpt' | 'polish' | 'summarize' | 'outline') {
    setError('');
    setPreviewNotice('');
    setAiLoading(true);
    try {
      const res = await api.aiAssist({task, title, content: bodyMdx});
      if (!res.result) return;
      if (task === 'excerpt') {
        setExcerpt(res.result.slice(0, 300));
        setPreviewNotice('AI generated SEO excerpt.');
      } else if (task === 'polish') {
        setBodyMdx(res.result);
        if (editor) editor.commands.setContent(res.result);
        setPreviewNotice('AI polished document content.');
      } else {
        const nextMd = `${bodyMdx}\n\n${res.result}\n`;
        setBodyMdx(nextMd);
        if (editor) editor.commands.setContent(nextMd);
        setPreviewNotice(`AI appended ${task} to editor.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI assist failed.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSaveAsTemplate() {
    const tplName = window.prompt('Save current editor content as reusable template name:');
    if (!tplName?.trim()) return;
    try {
      const res = await api.createTemplate({
        name: tplName.trim(),
        description: excerpt || 'Saved from editor',
        body_mdx: bodyMdx,
        frontmatter_json: frontmatterJson,
        content_type_id: contentTypeId,
      });
      setTemplates((prev) => [res.template, ...prev]);
      setPreviewNotice(`Template "${tplName.trim()}" saved!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    }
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
    if (editor && (editorMode === 'visual' || editorMode === 'split')) {
      const storage = editor.storage as unknown as {
        markdown?: {getMarkdown: () => string};
      };
      if (storage.markdown?.getMarkdown) {
        latestMarkdown = normalizeMdxWidgets(storage.markdown.getMarkdown());
      }
    }
    latestMarkdown = normalizeMdxWidgets(latestMarkdown);

    setSaving(true);
    try {
      const targetStatus = submitForReview
        ? 'pending_approval'
        : user.role === 'contributor' && status === 'published'
          ? 'pending_approval'
          : status;

      const mergedFm: Record<string, unknown> = {...parsedFm};
      if (excerpt.trim() && !mergedFm.description) {
        mergedFm.description = excerpt.trim();
      }
      const finalFrontmatterJson = JSON.stringify(mergedFm, null, 2);

      const payload = {
        content_type_id: contentTypeId,
        slug: slug.trim(),
        title: title.trim(),
        excerpt: excerpt.trim(),
        body_mdx: latestMarkdown,
        frontmatter_json: finalFrontmatterJson,
        status: targetStatus,
        comments_enabled: commentsEnabled,
        locale: locale.trim() || 'en',
      };

      let savedPostId = post?.id;
      if (post) {
        await api.updatePost(post.id, payload);
      } else {
        const created = await api.createPost(payload);
        savedPostId = created.post.id;
      }

      // Feature #1: Auto-create one-off publish / unpublish schedules when set
      if (savedPostId && user.role !== 'contributor') {
        if (schedulePublishAt) {
          await api.createSchedule({
            post_id: savedPostId,
            action: 'publish',
            schedule_type: 'once',
            run_at: new Date(schedulePublishAt).toISOString(),
          });
        }
        if (scheduleUnpublishAt) {
          await api.createSchedule({
            post_id: savedPostId,
            action: 'unpublish',
            schedule_type: 'once',
            run_at: new Date(scheduleUnpublishAt).toISOString(),
          });
        }
      }
      try {
        window.localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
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
          <span className="badge badgeDraft num">
            {readStats.words} words · {readStats.minutes} min read
          </span>
          {templates.length > 0 && (
            <select
              className="select"
              style={{width: 'auto', fontSize: '0.8rem', padding: '0.25rem 0.5rem'}}
              defaultValue=""
              onChange={(e) => {
                const tpl = templates.find((t) => t.id === Number(e.target.value));
                if (!tpl) return;
                setBodyMdx(tpl.body_mdx);
                setFrontmatterJson(tpl.frontmatter_json || '{}');
                if (editor) editor.commands.setContent(escapeWidgetsForTiptap(tpl.body_mdx));
                e.target.value = '';
              }}
            >
              <option value="">Load Template...</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          {user.role !== 'contributor' && (
            <button
              type="button"
              className="btn btnSm"
              title="Save current content as a reusable template"
              onClick={() => void handleSaveAsTemplate()}
            >
              <BookTemplate size={14} /> Save Template
            </button>
          )}
          {post && (
            <button
              type="button"
              className="btn btnSm"
              title="Copy secret draft preview link"
              onClick={() => void handleShareDraftPreview()}
            >
              <Share2 size={14} /> Share Preview
            </button>
          )}
          <button
            type="button"
            className={`btn btnSm ${editorMode === 'visual' ? 'btnPrimary' : ''}`}
            onClick={() => switchEditorMode('visual')}
          >
            Visual (Tiptap)
          </button>
          <button
            type="button"
            className={`btn btnSm ${editorMode === 'split' ? 'btnPrimary' : ''}`}
            onClick={() => switchEditorMode('split')}
          >
            <Columns2 size={14} /> Split Preview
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
      {previewNotice && <div className="alertSuccess">{previewNotice}</div>}
      {recoveredDraft && (
        <div className="alertSuccess rowBetween">
          <span>
            Auto-saved local draft found ({recoveredDraft.savedAt || 'recent'}). Restore it?
          </span>
          <div className="toolbar">
            <button
              type="button"
              className="btn btnPrimary btnSm"
              onClick={() => {
                if (recoveredDraft.title) setTitle(recoveredDraft.title);
                setBodyMdx(recoveredDraft.body_mdx);
                if (editor) editor.commands.setContent(escapeWidgetsForTiptap(recoveredDraft.body_mdx));
                setRecoveredDraft(null);
              }}
            >
              Restore Draft
            </button>
            <button
              type="button"
              className="btn btnSm"
              onClick={() => {
                window.localStorage.removeItem(draftStorageKey);
                setRecoveredDraft(null);
              }}
            >
              Discard
            </button>
          </div>
        </div>
      )}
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
            <label className="fieldLabel" htmlFor="ed-locale">Language (i18n)</label>
            <input
              id="ed-locale"
              className="input"
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              placeholder="en"
              title="Default: en. Non-English syncs to i18n/<locale>/..."
            />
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
          {(editorMode === 'visual' || editorMode === 'split') && editor && (
            <>
              <select
                className="select"
                style={{width: 'auto', fontSize: '0.8rem', padding: '0.24rem 0.45rem'}}
                aria-label="Heading level"
                value={
                  ([1, 2, 3, 4, 5, 6] as const).find((lvl) =>
                    editor.isActive('heading', {level: lvl}),
                  ) || 0
                }
                onChange={(e) => {
                  const lvl = Number(e.target.value);
                  if (lvl === 0) {
                    editor.chain().focus().setParagraph().run();
                  } else {
                    editor
                      .chain()
                      .focus()
                      .toggleHeading({level: lvl as 1 | 2 | 3 | 4 | 5 | 6})
                      .run();
                  }
                }}
              >
                <option value={0}>Paragraph</option>
                <option value={1}>Heading 1</option>
                <option value={2}>Heading 2</option>
                <option value={3}>Heading 3</option>
                <option value={4}>Heading 4</option>
                <option value={5}>Heading 5</option>
                <option value={6}>Heading 6</option>
              </select>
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
                title="Insert 3x3 Table"
                onClick={() =>
                  editor.chain().focus().insertTable({rows: 3, cols: 3, withHeaderRow: true}).run()
                }
              >
                <TableIcon size={14} /> Table
              </button>
              {editor.isActive('table') && (
                <>
                  <button
                    type="button"
                    className="btn btnSm"
                    onClick={() => editor.chain().focus().addRowAfter().run()}
                  >
                    +Row
                  </button>
                  <button
                    type="button"
                    className="btn btnSm"
                    onClick={() => editor.chain().focus().addColumnAfter().run()}
                  >
                    +Col
                  </button>
                  <button
                    type="button"
                    className="btn btnDanger btnSm"
                    onClick={() => editor.chain().focus().deleteTable().run()}
                  >
                    Del Table
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btnSm"
                title="Insert Docusaurus Callout (:::tip / :::warning / :::danger)"
                onClick={() => insertCallout('tip')}
              >
                <AlertTriangle size={14} /> Callout
              </button>
              <button
                type="button"
                className="btn btnSm"
                title="Insert Mermaid Wiring / Flowchart Diagram"
                onClick={insertMermaidDiagram}
              >
                <GitBranch size={14} /> Mermaid
              </button>
              <button
                type="button"
                className={`btn btnSm ${showSlashMenu ? 'btnPrimary' : ''}`}
                title="Slash Command Menu (/)"
                onClick={() => setShowSlashMenu((v) => !v)}
              >
                <Slash size={14} /> Commands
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
          <button
            type="button"
            className={`btn btnSm ${showWidgetPicker ? 'btnPrimary' : ''}`}
            title="Insert Live Watcher, Calculator, Snippet, or Glossary Term"
            onClick={() => setShowWidgetPicker((v) => !v)}
          >
            <Radio size={14} /> + Widgets &amp; Snippets
          </button>
          <button
            type="button"
            className={`btn btnSm ${showDocLinkPicker ? 'btnPrimary' : ''}`}
            title="Insert Internal Doc Link ([[ Wiki-Link)"
            onClick={() => setShowDocLinkPicker((v) => !v)}
          >
            [[ Link Doc
          </button>
          <select
            className="select"
            style={{width: 'auto', fontSize: '0.8rem', padding: '0.24rem 0.45rem'}}
            disabled={aiLoading}
            defaultValue=""
            aria-label="AI Writing Assistant"
            onChange={(e) => {
              const task = e.target.value as 'excerpt' | 'polish' | 'summarize' | 'outline' | '';
              e.target.value = '';
              if (task) void handleAiAssist(task);
            }}
          >
            <option value="">{aiLoading ? 'AI Thinking...' : 'AI Assist...'}</option>
            <option value="excerpt">Generate SEO Excerpt</option>
            <option value="polish">Fix Grammar &amp; Polish</option>
            <option value="summarize">Append Key Takeaways</option>
            <option value="outline">Generate Outline</option>
          </select>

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

        {showWidgetPicker && (
          <div
            className="stack"
            style={{
              padding: '0.65rem 0.85rem',
              borderBottom: '1px solid var(--border)',
              background: 'var(--surface-subtle)',
              gap: '0.5rem',
            }}
          >
            <div className="rowBetween">
              <strong style={{fontSize: '0.82rem'}}>
                Insert Live Watcher Widget (Auto-Synced — No Copy-Paste Needed)
              </strong>
              <button
                type="button"
                className="btn btnSm"
                onClick={() => setShowWidgetPicker(false)}
              >
                <X size={13} />
              </button>
            </div>
            {watchers.length === 0 ? (
              <div style={{fontSize: '0.8rem', color: 'var(--text-muted)'}}>
                No Live Watchers configured yet. Add providers in the Live Watchers sidebar tab first.
              </div>
            ) : (
              <>
                <div className="toolbar" style={{gap: '0.4rem', flexWrap: 'wrap'}}>
                  <span style={{fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)'}}>
                    Group Widgets:
                  </span>
                  {watcherGroups.map((g) => (
                    <React.Fragment key={g}>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => insertMarkdownSnippet(`<LiveCounterGrid group="${g}" />`)}
                      >
                        Flex Cubes Grid ({g})
                      </button>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => insertMarkdownSnippet(`<LiveTicker group="${g}" />`)}
                      >
                        Ticker Strip ({g})
                      </button>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => insertMarkdownSnippet(`<LiveCounterTable group="${g}" />`)}
                      >
                        Full Table + Calc ({g})
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                <div className="toolbar" style={{gap: '0.4rem', flexWrap: 'wrap'}}>
                  <span style={{fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)'}}>
                    Single Provider:
                  </span>
                  {watchers.map((w) => (
                    <React.Fragment key={w.id}>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => insertMarkdownSnippet(`<LiveCounter id="${w.slug}" compact />`)}
                      >
                        Cube: {w.name}
                      </button>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => insertMarkdownSnippet(`<LiveCounter id="${w.slug}" showHistory />`)}
                      >
                        Card + Chart: {w.name}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </>
            )}
            <div className="toolbar" style={{gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px solid var(--border)'}}>
              <span style={{fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)'}}>
                Solar Calculators:
              </span>
              <button
                type="button"
                className="btn btnSm"
                onClick={() => insertMarkdownSnippet('<SolarSizer />')}
              >
                + Solar Sizer
              </button>
              <button
                type="button"
                className="btn btnSm"
                onClick={() => insertMarkdownSnippet('<PaybackCalculator />')}
              >
                + Payback ROI Calc
              </button>
              <button
                type="button"
                className="btn btnSm"
                onClick={() => insertMarkdownSnippet('<ApplianceLoadCalc />')}
              >
                + Appliance Load Calc
              </button>
            </div>
            {snippets.length > 0 && (
              <div className="toolbar" style={{gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px solid var(--border)'}}>
                <span style={{fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)'}}>
                  Reusable Snippets:
                </span>
                {snippets.map((sn) => (
                  <button
                    key={sn.id}
                    type="button"
                    className="btn btnSm"
                    title={sn.description || sn.slug}
                    onClick={() => insertMarkdownSnippet(`{{snippet:${sn.slug}}}`)}
                  >
                    {sn.name}
                  </button>
                ))}
              </div>
            )}
            {glossary.length > 0 && (
              <div className="toolbar" style={{gap: '0.4rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px solid var(--border)'}}>
                <span style={{fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)'}}>
                  Glossary Tooltip:
                </span>
                {glossary.slice(0, 12).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="btn btnSm"
                    title={g.definition}
                    onClick={() => insertMarkdownSnippet(`<GlossaryTerm term="${g.term}" />`)}
                  >
                    {g.term}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {showDocLinkPicker && (
          <div
            className="stack"
            style={{
              padding: '0.6rem 0.85rem',
              borderBottom: '1px solid var(--border)',
              background: 'var(--surface-subtle)',
              gap: '0.45rem',
            }}
          >
            <div className="rowBetween">
              <strong style={{fontSize: '0.82rem'}}>Insert Internal Guide Link ([[ Wiki-Link)</strong>
              <button type="button" className="btn btnSm" onClick={() => setShowDocLinkPicker(false)}>
                <X size={13} />
              </button>
            </div>
            <input
              className="input"
              placeholder="Search guides by title or slug..."
              value={docLinkQuery}
              onChange={(e) => setDocLinkQuery(e.target.value)}
              autoFocus
            />
            <div className="toolbar" style={{gap: '0.35rem', flexWrap: 'wrap', maxHeight: 130, overflowY: 'auto'}}>
              {allPosts
                .filter((p) => {
                  const q = docLinkQuery.trim().toLowerCase();
                  return !q || p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q);
                })
                .slice(0, 12)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="btn btnSm"
                    onClick={() => {
                      const cleanSlug = p.slug
                        .split('/')
                        .map((seg) => seg.replace(/^\d+-/, ''))
                        .join('/');
                      const mdLink = `[${p.title}](/docs/${cleanSlug})`;
                      if (editor && (editorMode === 'visual' || editorMode === 'split')) {
                        editor
                          .chain()
                          .focus()
                          .insertContent(`<a href="/docs/${cleanSlug}">${p.title}</a> `)
                          .run();
                      } else {
                        setBodyMdx((prev) => `${prev}\n${mdLink}`);
                      }
                      setShowDocLinkPicker(false);
                      setDocLinkQuery('');
                    }}
                  >
                    {p.title}
                  </button>
                ))}
            </div>
          </div>
        )}

        {showSlashMenu && (
          <div
            className="toolbar"
            style={{
              padding: '0.5rem 0.75rem',
              borderBottom: '1px solid var(--border)',
              background: 'var(--surface-subtle)',
              gap: '0.4rem',
              flexWrap: 'wrap',
            }}
          >
            <span style={{fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)'}}>
              / Slash Insert:
            </span>
            <button
              type="button"
              className="btn btnSm"
              onClick={() => {
                editor?.chain().focus().toggleHeading({level: 2}).run();
                setShowSlashMenu(false);
              }}
            >
              /h2 Heading
            </button>
            <button
              type="button"
              className="btn btnSm"
              onClick={() => {
                editor?.chain().focus().insertTable({rows: 3, cols: 3, withHeaderRow: true}).run();
                setShowSlashMenu(false);
              }}
            >
              /table 3x3
            </button>
            <button type="button" className="btn btnSm" onClick={() => insertCallout('tip')}>
              /tip Callout
            </button>
            <button type="button" className="btn btnSm" onClick={() => insertCallout('warning')}>
              /warning Callout
            </button>
            <button type="button" className="btn btnSm" onClick={() => insertCallout('danger')}>
              /danger Callout
            </button>
            <button type="button" className="btn btnSm" onClick={insertMermaidDiagram}>
              /mermaid Diagram
            </button>
            <button
              type="button"
              className="btn btnSm"
              onClick={() => {
                setShowSlashMenu(false);
                inlineImageInputRef.current?.click();
              }}
            >
              /image Upload
            </button>
          </div>
        )}

        {editorMode === 'visual' ? (
          <div
            className="tiptapSurface"
            onDrop={(e) => {
              const files = Array.from(e.dataTransfer.files || []).filter((f) =>
                f.type.startsWith('image/'),
              );
              if (files.length > 0) {
                e.preventDefault();
                void uploadAndInsertImages(files);
              }
            }}
            onDragOver={(e) => {
              if (Array.from(e.dataTransfer.types || []).includes('Files')) {
                e.preventDefault();
              }
            }}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData?.files || []).filter((f) =>
                f.type.startsWith('image/'),
              );
              if (files.length > 0) {
                e.preventDefault();
                void uploadAndInsertImages(files);
              }
            }}
          >
            <EditorContent editor={editor} />
          </div>
        ) : editorMode === 'split' ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              borderTop: '1px solid var(--border)',
              gap: '0.5rem',
            }}
          >
            <div
              className="tiptapSurface"
              style={{
                borderRight: '1px solid var(--border)',
                maxHeight: 680,
                overflowY: 'auto',
              }}
              onScroll={(e) => {
                const src = e.currentTarget;
                const dst = previewScrollRef.current;
                if (!dst) return;
                const maxSrc = src.scrollHeight - src.clientHeight;
                const maxDst = dst.scrollHeight - dst.clientHeight;
                if (maxSrc > 0 && maxDst > 0) {
                  dst.scrollTop = (src.scrollTop / maxSrc) * maxDst;
                }
              }}
              onDrop={(e) => {
                const files = Array.from(e.dataTransfer.files || []).filter((f) =>
                  f.type.startsWith('image/'),
                );
                if (files.length > 0) {
                  e.preventDefault();
                  void uploadAndInsertImages(files);
                }
              }}
              onDragOver={(e) => {
                if (Array.from(e.dataTransfer.types || []).includes('Files')) {
                  e.preventDefault();
                }
              }}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData?.files || []).filter((f) =>
                  f.type.startsWith('image/'),
                );
                if (files.length > 0) {
                  e.preventDefault();
                  void uploadAndInsertImages(files);
                }
              }}
            >
              <EditorContent editor={editor} />
            </div>
            <LiveMdxPreview
              markdown={bodyMdx}
              watchers={watchers}
              snippets={snippets}
              glossary={glossary}
              scrollRef={previewScrollRef}
            />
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

      <div className="panel stack" style={{gap: '0.75rem'}}>
        <div className="rowBetween">
          <div style={{fontSize: '0.86rem', color: 'var(--text-muted)'}}>
            <strong>Page Options</strong> — Sidebar order, label, tags &amp; layout (managed automatically)
          </div>
          <button
            type="button"
            className="btn btnSm"
            onClick={() => setShowPageOptions((v) => !v)}
          >
            {showPageOptions ? 'Hide Options' : 'Customize Options'}
          </button>
        </div>

        {showPageOptions && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ed-sb-label">
                Sidebar Label (optional)
              </label>
              <input
                id="ed-sb-label"
                className="input"
                value={typeof parsedFm.sidebar_label === 'string' ? parsedFm.sidebar_label : ''}
                onChange={(e) => updateFrontmatterField('sidebar_label', e.target.value.trim())}
                placeholder="Defaults to page title"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ed-sb-pos">
                Sidebar Order
              </label>
              <input
                id="ed-sb-pos"
                type="number"
                min={1}
                className="input"
                value={typeof parsedFm.sidebar_position === 'number' ? parsedFm.sidebar_position : 1}
                onChange={(e) =>
                  updateFrontmatterField(
                    'sidebar_position',
                    Math.max(1, Number(e.target.value) || 1),
                  )
                }
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ed-tags">
                Tags (comma-separated)
              </label>
              <input
                id="ed-tags"
                className="input"
                value={Array.isArray(parsedFm.tags) ? parsedFm.tags.join(', ') : ''}
                onChange={(e) =>
                  updateFrontmatterField(
                    'tags',
                    e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  )
                }
                placeholder="guide, setup, faq"
              />
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.84rem',
                paddingTop: '1.1rem',
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(parsedFm.hide_table_of_contents)}
                onChange={(e) =>
                  updateFrontmatterField(
                    'hide_table_of_contents',
                    e.target.checked ? true : undefined,
                  )
                }
              />
              Hide Table of Contents
            </label>
            {user.role !== 'contributor' && (
              <>
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="ed-sched-pub">
                    Schedule Publish (optional)
                  </label>
                  <input
                    id="ed-sched-pub"
                    type="datetime-local"
                    className="input"
                    value={schedulePublishAt}
                    onChange={(e) => setSchedulePublishAt(e.target.value)}
                  />
                </div>
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="ed-sched-unpub">
                    Auto-Unpublish At (optional)
                  </label>
                  <input
                    id="ed-sched-unpub"
                    type="datetime-local"
                    className="input"
                    value={scheduleUnpublishAt}
                    onChange={(e) => setScheduleUnpublishAt(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Feature #3: SEO & Auto-Generated OpenGraph Social Card Studio */}
      <div className="panel stack" style={{gap: '0.65rem'}}>
        <div className="rowBetween">
          <div>
            <strong style={{fontSize: '0.9rem'}}>SEO &amp; Social Card Studio (OpenGraph)</strong>
            <div style={{fontSize: '0.78rem', color: 'var(--text-muted)'}}>
              Google Search preview + automatic 1200x630 OpenGraph preview card.
            </div>
          </div>
          <button
            type="button"
            className="btn btnSm"
            onClick={() => setShowSeoPanel((v) => !v)}
          >
            {showSeoPanel ? 'Hide SEO Preview' : 'SEO & Social Card'}
          </button>
        </div>

        {showSeoPanel && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '0.9rem',
            }}
          >
            <div className="stack" style={{gap: '0.55rem'}}>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="ed-seo-desc">
                  Meta Description ({String(parsedFm.description || excerpt || '').length}/160)
                </label>
                <textarea
                  id="ed-seo-desc"
                  className="input"
                  rows={2}
                  value={typeof parsedFm.description === 'string' ? parsedFm.description : excerpt}
                  onChange={(e) => updateFrontmatterField('description', e.target.value)}
                  placeholder="Concise summary shown in Google and Facebook/Discord previews"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="ed-seo-image">
                  Custom Social Image URL (optional — auto-generated if blank)
                </label>
                <input
                  id="ed-seo-image"
                  className="input"
                  value={typeof parsedFm.image === 'string' ? parsedFm.image : ''}
                  onChange={(e) => updateFrontmatterField('image', e.target.value.trim())}
                  placeholder={`/api/public/og/${slug || 'default'}.png`}
                />
              </div>
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: '0.75rem',
                  background: 'var(--bg-muted)',
                }}
              >
                <div style={{fontSize: '0.72rem', color: 'var(--text-muted)'}}>
                  Google Search Preview · /docs/{slug || 'your-slug'}
                </div>
                <div style={{fontSize: '0.98rem', fontWeight: 700, color: '#1a0dab', marginTop: 2}}>
                  {title || 'Untitled Guide'}
                </div>
                <div style={{fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2}}>
                  {(typeof parsedFm.description === 'string' && parsedFm.description) ||
                    excerpt ||
                    'Add an excerpt or meta description to control how this page appears in search results.'}
                </div>
              </div>
            </div>

            <div className="stack" style={{gap: '0.45rem'}}>
              <span className="fieldLabel">Facebook / Discord / Messenger Card Preview</span>
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  overflow: 'hidden',
                  background: 'var(--bg-elevated)',
                }}
              >
                <img
                  src={
                    typeof parsedFm.image === 'string' && parsedFm.image
                      ? parsedFm.image
                      : `/api/public/og/${encodeURIComponent(slug || 'default')}.png`
                  }
                  alt="OpenGraph social preview"
                  style={{width: '100%', aspectRatio: '1200 / 630', objectFit: 'cover', display: 'block'}}
                />
                <div style={{padding: '0.6rem 0.75rem'}}>
                  <div style={{fontSize: '0.86rem', fontWeight: 700}}>{title || 'Untitled Guide'}</div>
                  <div style={{fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2}}>
                    {(typeof parsedFm.description === 'string' && parsedFm.description) || excerpt || 'Auto-generated OpenGraph card'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* #8 Pre-Build MDX Syntax Issues Banner */}
      {mdxIssues.length > 0 && (
        <div
          className="panel stack"
          style={{
            gap: '0.4rem',
            borderColor: mdxIssues.some((i) => i.severity === 'error')
              ? 'var(--danger)'
              : 'var(--warning)',
          }}
        >
          <div className="rowBetween">
            <strong style={{fontSize: '0.86rem'}}>
              MDX Syntax Check ({mdxIssues.length} issue{mdxIssues.length === 1 ? '' : 's'})
            </strong>
            <button type="button" className="btn btnSm" onClick={() => setMdxIssues([])}>
              Dismiss
            </button>
          </div>
          {mdxIssues.map((iss, idx) => (
            <div key={idx} style={{fontSize: '0.8rem', color: iss.severity === 'error' ? 'var(--danger)' : 'var(--text-muted)'}}>
              <strong>Line {iss.line} ({iss.severity}):</strong> {iss.message}
            </div>
          ))}
        </div>
      )}

      <div className="rowBetween">
        <div className="toolbar">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btnSm"
            disabled={validatingMdx}
            onClick={async () => {
              setValidatingMdx(true);
              try {
                let latest = bodyMdx;
                if (editor && (editorMode === 'visual' || editorMode === 'split')) {
                  const storage = editor.storage as unknown as {
                    markdown?: {getMarkdown: () => string};
                  };
                  if (storage.markdown?.getMarkdown) {
                    latest = normalizeMdxWidgets(storage.markdown.getMarkdown());
                  }
                }
                const res = await api.validateMdx(latest);
                setMdxIssues(res.issues);
                if (res.issues.length === 0) {
                  setPreviewNotice('MDX syntax looks clean — ready to build!');
                }
              } catch {
                // ignore
              } finally {
                setValidatingMdx(false);
              }
            }}
          >
            {validatingMdx ? 'Checking...' : 'Check MDX'}
          </button>
        </div>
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
