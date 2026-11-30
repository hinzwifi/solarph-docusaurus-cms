import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import type {DbClient} from '../db/database.js';

export interface PostSyncRecord {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  body_mdx: string;
  frontmatter_json: string;
  file_path: string;
  status: string;
  comments_enabled: number;
  directory: string;
  locale?: string;
}

function safeResolveDocPath(docsDir: string, relPath: string): string {
  const normalized = relPath.replace(/^\/+/, '').replace(/\.\./g, '');
  const full = path.resolve(docsDir, normalized);
  if (!full.startsWith(path.resolve(docsDir))) {
    throw new Error('Path escapes Docusaurus docs directory.');
  }
  return full;
}

function extractTitle(data: Record<string, unknown>, body: string, fallback: string): string {
  if (typeof data.title === 'string' && data.title.trim()) {
    return data.title.trim();
  }
  const headingMatch = body.match(/^#\s+(.+)$/m);
  if (headingMatch?.[1]) {
    return headingMatch[1].trim();
  }
  return fallback;
}

function extractExcerpt(body: string): string {
  const plain = body
    .replace(/^import\s.+$/gm, '')
    .replace(/^#+\s.+$/gm, '')
    .replace(/[`*_>#|[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.slice(0, 220);
}

function walkMarkdownFiles(dir: string, baseDir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMarkdownFiles(full, baseDir, out);
    } else if (entry.isFile() && /\.(md|mdx)$/i.test(entry.name)) {
      out.push(path.relative(baseDir, full));
    }
  }
  return out;
}

export function importExistingDocs(db: DbClient, docsDir: string): number {
  const files = walkMarkdownFiles(docsDir, docsDir);
  if (files.length === 0) return 0;

  const types = db
    .prepare('SELECT id, slug, directory FROM content_types')
    .all() as {id: number; slug: string; directory: string}[];

  const defaultType =
    types.find((t) => t.directory === '') || types[0];
  if (!defaultType) return 0;

  const findExisting = db.prepare('SELECT id FROM posts WHERE file_path = ? OR slug = ?');
  const insertPost = db.prepare(`
    INSERT INTO posts (
      content_type_id, slug, title, excerpt, body_mdx, frontmatter_json,
      file_path, status, comments_enabled, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'published', 1, datetime('now'))
  `);

  let imported = 0;
  const tx = db.transaction(() => {
    for (const relPath of files) {
      const normalizedRel = relPath.split(path.sep).join('/');
      const dirPart = path.posix.dirname(normalizedRel);
      const matchedType =
        types.find((t) => t.directory && dirPart === t.directory) || defaultType;

      const slugBase = normalizedRel
        .replace(/\.(md|mdx)$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9/._-]+/g, '-');

      if (findExisting.get(normalizedRel, slugBase)) {
        continue;
      }

      const fullPath = path.join(docsDir, relPath);
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const parsed = matter(raw);
      const title = extractTitle(
        parsed.data as Record<string, unknown>,
        parsed.content,
        path.basename(slugBase),
      );
      const excerpt = extractExcerpt(parsed.content);

      insertPost.run(
        matchedType.id,
        slugBase,
        title,
        excerpt,
        parsed.content.trim(),
        JSON.stringify(parsed.data || {}),
        normalizedRel,
      );
      imported += 1;
    }
  });
  tx();
  return imported;
}

let snippetLoader: ((slug: string) => string | null) | null = null;

export function registerSnippetLoader(loader: (slug: string) => string | null): void {
  snippetLoader = loader;
}

function expandSnippetsInMdx(body: string): string {
  if (!snippetLoader || !body.includes('{{snippet:')) return body;
  return body.replace(/\{\{\s*snippet:([a-z0-9-_]+)\s*\}\}/gi, (match, slug: string) => {
    const resolved = snippetLoader?.(slug.toLowerCase());
    return resolved !== null && resolved !== undefined ? resolved : match;
  });
}

function sanitizeMdxForDocusaurus(body: string): string {
  // Process line-by-line while preserving fenced code blocks intact
  const lines = body.split(/\r?\n/);
  let inFence = false;
  const out = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    return line
      .replace(/<colgroup\b[^>]*>[\s\S]*?<\/colgroup>/gi, '')
      .replace(/<\/?colgroup\b[^>]*>/gi, '')
      .replace(/<col\b([^>]*?)(?<!\/)>/gi, '<col$1 />')
      .replace(/<br\b([^>]*?)(?<!\/)>/gi, '<br$1 />')
      .replace(/<hr\b([^>]*?)(?<!\/)>/gi, '<hr$1 />')
      // MDX v3 / React JSX rejects string style="..." attributes (e.g. from Tiptap HTML tables)
      .replace(/(<[a-zA-Z][^>]*?)\s+style=(?:"[^"]*"|'[^']*')/g, '$1')
      .replace(/(<[a-zA-Z][^>]*?)\s+colspan=/gi, '$1 colSpan=')
      .replace(/(<[a-zA-Z][^>]*?)\s+rowspan=/gi, '$1 rowSpan=');
  });
  return out.join('\n');
}

export function syncPostToDocusaurus(
  docsDir: string,
  post: PostSyncRecord,
): string {
  const cleanSlug = post.slug
    .replace(/[^a-z0-9/_-]+/gi, '-')
    .replace(/^\/+|\/+$/g, '');
  const hasMdx = /import\s+.+\s+from\s+|<\w+[\s/>]/.test(post.body_mdx);
  const ext = post.file_path.endsWith('.mdx') || hasMdx ? '.mdx' : '.md';

  const relPath =
    post.file_path ||
    (post.directory
      ? `${post.directory}/${path.posix.basename(cleanSlug)}${ext}`
      : `${cleanSlug}${ext}`);

  // #6 Multi-Language (i18n): non-default locales write to i18n/<locale>/docusaurus-plugin-content-docs/current/
  const cleanLocale = (post.locale || 'en').replace(/[^a-zA-Z0-9_-]/g, '');
  const targetDocsRoot =
    cleanLocale && cleanLocale !== 'en'
      ? path.resolve(
          path.dirname(docsDir),
          'i18n',
          cleanLocale,
          'docusaurus-plugin-content-docs',
          'current',
        )
      : docsDir;

  const fullPath = safeResolveDocPath(targetDocsRoot, relPath);

  if (post.status !== 'published') {
    return relPath;
  }

  let frontmatter: Record<string, unknown> = {};
  try {
    frontmatter = JSON.parse(post.frontmatter_json || '{}') as Record<string, unknown>;
  } catch {
    frontmatter = {};
  }

  frontmatter.title = frontmatter.title || post.title;
  if (!frontmatter.description && post.excerpt) {
    frontmatter.description = post.excerpt;
  }
  if (!frontmatter.image) {
    frontmatter.image = `/api/public/og/${encodeURIComponent(post.slug)}.png`;
  }
  frontmatter.comments_enabled = Boolean(post.comments_enabled);

  const expandedBody = sanitizeMdxForDocusaurus(expandSnippetsInMdx(post.body_mdx.trim()));
  const fileContent = matter.stringify(`${expandedBody}\n`, frontmatter);
  fs.mkdirSync(path.dirname(fullPath), {recursive: true});
  fs.writeFileSync(fullPath, fileContent, 'utf-8');

  return relPath;
}

export function removePostFromDocusaurus(docsDir: string, filePath: string): void {
  if (!filePath) return;
  try {
    const fullPath = safeResolveDocPath(docsDir, filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // Ignore safe removal errors
  }
}

export function syncCategoryJson(
  docsDir: string,
  directory: string,
  label: string,
  position: number,
  description = '',
): void {
  const cleanDir = directory.replace(/^\/+|\/+$/g, '').replace(/\.\./g, '');
  if (!cleanDir) return;
  const dirPath = safeResolveDocPath(docsDir, cleanDir);
  fs.mkdirSync(dirPath, {recursive: true});
  const categoryFile = path.join(dirPath, '_category_.json');
  const payload = {
    label,
    position,
    link: {
      type: 'generated-index',
      description: description || `${label} documentation`,
    },
  };
  fs.writeFileSync(categoryFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf-8');
}
