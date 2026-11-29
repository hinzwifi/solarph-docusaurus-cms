import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type {DbClient} from '../db/database.js';
import {LruCache} from './cache.js';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxChars);
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}...`;
  }
  return lines;
}

const ogImageCache = new LruCache<Buffer>(64, 30 * 60 * 1000);

export function clearOgImageCache(): void {
  ogImageCache.clear();
}

export async function generateOgImagePng(
  db: DbClient,
  repoRoot: string,
  slug: string,
): Promise<Buffer> {
  const cached = ogImageCache.get(slug);
  if (cached) return cached;

  let siteTitle = 'Docs Hub';
  let primaryColor = '#1e5041';
  let tagline = 'Documentation & Guides';

  try {
    const brandingPath = path.join(repoRoot, 'site-branding.json');
    if (fs.existsSync(brandingPath)) {
      const b = JSON.parse(fs.readFileSync(brandingPath, 'utf8'));
      if (b.title) siteTitle = String(b.title);
      if (b.primaryColor && /^#[0-9a-fA-F]{6}$/.test(b.primaryColor)) {
        primaryColor = b.primaryColor;
      }
      if (b.tagline) tagline = String(b.tagline);
    }
  } catch {
    // Use defaults
  }

  let postTitle = siteTitle;
  let postExcerpt = tagline;
  let categoryName = 'Guide';

  if (slug && slug !== 'default') {
    const post = db
      .prepare(
        `
        SELECT p.title, p.excerpt, ct.name as category_name
        FROM posts p
        LEFT JOIN content_types ct ON ct.id = p.content_type_id
        WHERE p.slug = ?
      `,
      )
      .get(slug) as
      | {title: string; excerpt: string; category_name: string | null}
      | undefined;
    if (post) {
      postTitle = post.title || siteTitle;
      postExcerpt = post.excerpt || tagline;
      categoryName = post.category_name || 'Documentation';
    }
  }

  const titleLines = wrapLines(postTitle, 28, 3);
  const excerptLines = wrapLines(postExcerpt, 60, 2);

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="80" y="${260 + idx * 72}" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="56" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join('\n');

  const excerptBaseY = 260 + titleLines.length * 72 + 24;
  const excerptSvg = excerptLines
    .map(
      (line, idx) =>
        `<text x="80" y="${excerptBaseY + idx * 34}" fill="rgba(255,255,255,0.82)" font-family="DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="400">${escapeXml(line)}</text>`,
    )
    .join('\n');

  const svg = `
    <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="55%" stop-color="${primaryColor}"/>
          <stop offset="100%" stop-color="#0b1220"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#bg)"/>
      <circle cx="1060" cy="110" r="220" fill="#ffffff" fill-opacity="0.06"/>
      <circle cx="140" cy="590" r="180" fill="#ffffff" fill-opacity="0.04"/>
      <rect x="80" y="76" width="${Math.min(460, Math.max(150, categoryName.length * 14 + 44))}" height="44" rx="22" fill="rgba(255,255,255,0.16)"/>
      <text x="102" y="105" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="700" letter-spacing="1">${escapeXml(categoryName.toUpperCase())}</text>
      ${titleSvg}
      ${excerptSvg}
      <line x1="80" y1="538" x2="1120" y2="538" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
      <text x="80" y="582" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(siteTitle)}</text>
      <text x="1120" y="582" text-anchor="end" fill="rgba(255,255,255,0.68)" font-family="DejaVu Sans, Arial, sans-serif" font-size="20">Powered by Docusaurus CMS</text>
    </svg>
  `;

  const png = await sharp(Buffer.from(svg)).png({compressionLevel: 8}).toBuffer();
  ogImageCache.set(slug, png);
  return png;
}
