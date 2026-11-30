import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import sharp from 'sharp';
import type {DbClient} from '../db/database.js';
import {assertSafeExternalUrl} from './crypto.js';
import type {AppriseNotifier} from './notifier.js';

const execFileAsync = promisify(execFile);

export type ExtractorType = 'json_path' | 'html_regex' | 'html_image_ocr' | 'manual';

export interface WatcherRow {
  id: number;
  slug: string;
  name: string;
  group_slug: string;
  source_url: string;
  display_url: string;
  extractor_type: ExtractorType;
  value_selector: string;
  fallback_selector: string;
  period_selector: string;
  prefix: string;
  suffix: string;
  decimals: number;
  min_value: number | null;
  max_value: number | null;
  require_review: number;
  poll_interval_hours: number;
  last_seen_asset_url: string;
  current_value: number | null;
  previous_value: number | null;
  current_period: string;
  status: 'active' | 'needs_attention' | 'paused';
  last_checked_at: string | null;
  last_error: string;
}

const MONTH_NAMES = [
  '',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

async function safeFetchBuffer(
  rawUrl: string,
  maxBytes = 2 * 1024 * 1024,
  timeoutMs = 8000,
): Promise<Buffer> {
  const safeUrl = assertSafeExternalUrl(rawUrl, 'Watcher URL');
  const res = await fetch(safeUrl, {
    headers: {
      'User-Agent': 'DocusaurusCMS-Watcher/1.0 (+self-hosted)',
      Accept: 'application/json,text/html,image/*,*/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Source returned HTTP ${res.status}`);
  }
  if (!res.body) {
    return Buffer.alloc(0);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          throw new Error(`Response exceeded ${Math.round(maxBytes / 1024)} KB limit.`);
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

function getByPath(obj: unknown, dotPath: string): unknown {
  if (!dotPath.trim()) return undefined;
  const parts = dotPath.trim().split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined;
      cur = cur[idx];
    } else if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

function safeRegexMatch(text: string, pattern: string): string | null {
  if (!pattern.trim() || pattern.length > 300) return null;
  const boundedText = text.slice(0, 250_000);
  try {
    const re = new RegExp(pattern, 'i');
    const m = re.exec(boundedText);
    if (!m) return null;
    return (m[1] ?? m[0] ?? '').trim();
  } catch {
    return null;
  }
}

export function extractPeriodFromText(text: string, customPattern = ''): string {
  if (customPattern.trim()) {
    const custom = safeRegexMatch(text, customPattern);
    if (custom) return custom;
  }
  const monthRegex =
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i;
  const m = monthRegex.exec(text.slice(0, 250_000));
  if (m) {
    const monthIdx = MONTH_NAMES.findIndex(
      (n) => n.toLowerCase() === m[1].toLowerCase(),
    );
    if (monthIdx > 0) {
      return `${m[2]}-${String(monthIdx).padStart(2, '0')}`;
    }
  }
  return new Date().toISOString().slice(0, 7);
}

export async function runOcrOnImageBuffer(
  imageBuffer: Buffer,
): Promise<{text: string; error?: string}> {
  const tmpFile = path.join(
    os.tmpdir(),
    `docscms-ocr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`,
  );
  try {
    // Preprocess with sharp (grayscale + normalize + sharpen) for better poster OCR accuracy
    await sharp(imageBuffer)
      .rotate()
      .resize({width: 1800, withoutEnlargement: true})
      .grayscale()
      .normalize()
      .sharpen()
      .png()
      .toFile(tmpFile);

    const {stdout} = await execFileAsync('tesseract', [tmpFile, 'stdout', '--psm', '6'], {
      timeout: 20_000,
      maxBuffer: 512 * 1024,
    });
    return {text: stdout.trim()};
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OCR failed.';
    return {
      text: '',
      error: msg.includes('ENOENT')
        ? 'tesseract-ocr binary not installed on host (works inside Docker or use Manual entry).'
        : msg,
    };
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

export function extractRateFromOcrText(
  ocrText: string,
  primaryPattern = '',
  fallbackPattern = '',
): number | null {
  const candidates = [
    primaryPattern,
    fallbackPattern,
    '(?:residential|total\\s+rate|effective\\s+rate)[\\s\\S]{0,120}?([0-9]{1,2}\\.[0-9]{2,4})',
    '(?:₱|PHP|P)\\s*([0-9]{1,2}\\.[0-9]{2,4})',
    '\\b([0-9]{1,2}\\.[0-9]{4})\\b',
  ].filter(Boolean);

  for (const pat of candidates) {
    const matched = safeRegexMatch(ocrText, pat);
    if (matched) {
      const n = Number(matched.replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

export function recordWatcherHistoryPoint(
  db: DbClient,
  watcherId: number,
  periodLabel: string,
  numericValue: number,
  proofUrl = '',
  notes = '',
): {changed: boolean; previousValue: number | null} {
  const w = db
    .prepare('SELECT current_value, current_period FROM watchers WHERE id = ?')
    .get(watcherId) as {current_value: number | null; current_period: string} | undefined;

  db.prepare(
    `
    INSERT INTO watcher_history (watcher_id, period_label, numeric_value, proof_url, notes, recorded_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(watcher_id, period_label) DO UPDATE SET
      numeric_value = excluded.numeric_value,
      proof_url = CASE WHEN excluded.proof_url != '' THEN excluded.proof_url ELSE watcher_history.proof_url END,
      notes = CASE WHEN excluded.notes != '' THEN excluded.notes ELSE watcher_history.notes END,
      recorded_at = datetime('now')
  `,
  ).run(watcherId, periodLabel, numericValue, proofUrl, notes);

  // Recompute latest & previous from sorted history so current/previous are always accurate
  const latestTwo = db
    .prepare(
      `
      SELECT period_label, numeric_value
      FROM watcher_history
      WHERE watcher_id = ?
      ORDER BY period_label DESC
      LIMIT 2
    `,
    )
    .all(watcherId) as {period_label: string; numeric_value: number}[];

  const latest = latestTwo[0];
  const prev = latestTwo[1];
  const changed =
    w?.current_value === null ||
    w?.current_value === undefined ||
    w.current_value !== latest.numeric_value ||
    w.current_period !== latest.period_label;

  db.prepare(
    `
    UPDATE watchers
    SET current_value = ?,
        previous_value = ?,
        current_period = ?,
        status = 'active',
        last_error = '',
        last_checked_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `,
  ).run(
    latest.numeric_value,
    prev ? prev.numeric_value : null,
    latest.period_label,
    watcherId,
  );

  return {changed, previousValue: prev ? prev.numeric_value : null};
}

function checkSanityBounds(watcher: WatcherRow, val: number): string | null {
  if (!Number.isFinite(val)) return 'Extracted value is not a valid number.';
  if (watcher.min_value !== null && val < watcher.min_value) {
    return `Extracted value (${val}) is below sanity min (${watcher.min_value}).`;
  }
  if (watcher.max_value !== null && val > watcher.max_value) {
    return `Extracted value (${val}) exceeds sanity max (${watcher.max_value}).`;
  }
  return null;
}

export async function pollWatcher(
  db: DbClient,
  watcher: WatcherRow,
  notifier?: AppriseNotifier,
  forceOcr = false,
): Promise<{ok: boolean; detail: string; reviewQueued?: boolean}> {
  if (watcher.extractor_type === 'manual' || !watcher.source_url.trim()) {
    return {ok: true, detail: 'Manual watcher — no remote URL to poll.'};
  }

  try {
    const buf = await safeFetchBuffer(watcher.source_url);
    const bodyText = buf.toString('utf-8');

    // 1. JSON Path Extractor (e.g. api.iliganlight.com)
    if (watcher.extractor_type === 'json_path') {
      const parsed = JSON.parse(bodyText) as unknown;

      // Auto-backfill array of {year, month, rate_per_kwh} objects if present
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
        const valueKey = watcher.value_selector.includes('.')
          ? watcher.value_selector.split('.').slice(1).join('.')
          : watcher.value_selector || 'rate_per_kwh';

        let savedCount = 0;
        let lastChanged = false;
        for (const item of parsed.slice(0, 24)) {
          const rec = item as Record<string, unknown>;
          const rawVal = getByPath(rec, valueKey);
          const num = Number(rawVal);
          if (!Number.isFinite(num)) continue;
          const boundErr = checkSanityBounds(watcher, num);
          if (boundErr) continue;

          let period = '';
          if (typeof rec.year === 'number' && typeof rec.month === 'number') {
            period = `${rec.year}-${String(rec.month).padStart(2, '0')}`;
          } else if (watcher.period_selector) {
            const pKey = watcher.period_selector.includes('.')
              ? watcher.period_selector.split('.').slice(1).join('.')
              : watcher.period_selector;
            const pVal = getByPath(rec, pKey);
            if (pVal) period = String(pVal);
          }
          if (!period) period = new Date().toISOString().slice(0, 7);

          const res = recordWatcherHistoryPoint(
            db,
            watcher.id,
            period,
            num,
            watcher.display_url || watcher.source_url,
          );
          if (res.changed) lastChanged = true;
          savedCount += 1;
        }

        if (savedCount === 0) {
          throw new Error(`No valid values matched JSON path "${watcher.value_selector}".`);
        }

        if (lastChanged) {
          const updated = db
            .prepare('SELECT current_value, current_period FROM watchers WHERE id = ?')
            .get(watcher.id) as {current_value: number; current_period: string};
          notifier?.notifyAsync(
            'review',
            `${watcher.name} Rate Updated`,
            `New value: ${watcher.prefix}${updated.current_value}${watcher.suffix} (${updated.current_period})`,
            'info',
          );
        }
        return {ok: true, detail: `Synced ${savedCount} period(s) from JSON API.`};
      }

      // Single JSON object extraction
      const rawVal = getByPath(parsed, watcher.value_selector);
      const num = Number(rawVal);
      const boundErr = checkSanityBounds(watcher, num);
      if (boundErr) throw new Error(boundErr);
      const rawPeriod = watcher.period_selector
        ? getByPath(parsed, watcher.period_selector)
        : '';
      const period = rawPeriod ? String(rawPeriod) : new Date().toISOString().slice(0, 7);
      const res = recordWatcherHistoryPoint(
        db,
        watcher.id,
        period,
        num,
        watcher.display_url || watcher.source_url,
      );
      if (res.changed) {
        notifier?.notifyAsync(
          'review',
          `${watcher.name} Updated`,
          `New value: ${watcher.prefix}${num}${watcher.suffix} (${period})`,
          'info',
        );
      }
      return {ok: true, detail: `Extracted ${watcher.prefix}${num}${watcher.suffix} (${period}).`};
    }

    // 2. HTML Regex Extractor (e.g. Meralco Drupal homepage)
    if (watcher.extractor_type === 'html_regex') {
      const matched =
        safeRegexMatch(bodyText, watcher.value_selector) ||
        safeRegexMatch(bodyText, watcher.fallback_selector);
      if (!matched) {
        throw new Error('Neither primary nor fallback regex matched the page HTML.');
      }
      const num = Number(matched.replace(/[^0-9.-]/g, ''));
      const boundErr = checkSanityBounds(watcher, num);
      if (boundErr) throw new Error(boundErr);
      const period = extractPeriodFromText(bodyText, watcher.period_selector);

      if (watcher.require_review) {
        db.prepare(
          `
          INSERT INTO watcher_reviews (watcher_id, candidate_value, candidate_period, asset_url, raw_ocr_text)
          VALUES (?, ?, ?, ?, ?)
        `,
        ).run(
          watcher.id,
          num,
          period,
          watcher.display_url || watcher.source_url,
          `Matched HTML value: ${matched} (${period})`,
        );
        db.prepare(
          "UPDATE watchers SET last_checked_at = datetime('now'), last_error = '', updated_at = datetime('now') WHERE id = ?",
        ).run(watcher.id);
        notifier?.notifyAsync(
          'review',
          `${watcher.name}: Rate Ready for Double-Check`,
          `Detected ${watcher.prefix}${num}${watcher.suffix} (${period}). Open Live Watchers → Double-Check Queue to approve.`,
          'info',
        );
        return {
          ok: true,
          reviewQueued: true,
          detail: `Queued ${watcher.prefix}${num}${watcher.suffix} (${period}) for admin double-check.`,
        };
      }

      const res = recordWatcherHistoryPoint(
        db,
        watcher.id,
        period,
        num,
        watcher.display_url || watcher.source_url,
      );
      if (res.changed) {
        notifier?.notifyAsync(
          'review',
          `${watcher.name} Rate Updated`,
          `New value: ${watcher.prefix}${num}${watcher.suffix} (${period})`,
          'info',
        );
      }
      return {ok: true, detail: `Extracted ${watcher.prefix}${num}${watcher.suffix} (${period}).`};
    }

    // 3. HTML Image Link + Lightweight Tesseract OCR (1-step like LANECO, or 2-step WordPress archive like ZANECO)
    if (watcher.extractor_type === 'html_image_ocr') {
      const collectImageUrls = (html: string): string[] => {
        const found: string[] = [];
        const bounded = html.slice(0, 250_000);
        // Prefer main post content (<article> / wp-block-image / entry-content) over site header/sidebar images
        const articleMatch = /<article[\s\S]*?<\/article>/i.exec(bounded);
        const searchZones = articleMatch ? [articleMatch[0], bounded] : [bounded];
        const patterns = [
          // WordPress Smush / Rocket / LiteSpeed lazy-loaded images (data-src / data-lazy-src / data-original)
          /<img[^>]+data-(?:lazy-)?src=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp))(?:\?[^"']*)?["']/gi,
          /<img[^>]+data-original=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp))(?:\?[^"']*)?["']/gi,
          // Direct image links (e.g. LANECO)
          /href=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp))(?:\?[^"']*)?["']/gi,
          // Standard img src
          /<img[^>]+src=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp))(?:\?[^"']*)?["']/gi,
        ];
        const skipRe = /(?:logo|icon|favicon|avatar|gravatar|emoji|banner|header|footer|150x150|100x100|32x32)/i;
        for (const zone of searchZones) {
          for (const re of patterns) {
            re.lastIndex = 0;
            let match: RegExpExecArray | null;
            while ((match = re.exec(zone)) !== null) {
              const url = match[1];
              if (url && !skipRe.test(url) && !found.includes(url)) {
                found.push(url);
              }
            }
          }
          if (found.length > 0) break;
        }
        return found;
      };

      let targetHtml = bodyText;
      let contextText = '';
      // Always check for 2-step WordPress / blog archive pages first (e.g. ZANECO category archive),
      // so <link rel="icon" href="...png"> in <head> never blocks following the newest post link.
      const postLinkMatch =
        /<h2[^>]*entry-title[^>]*>[\s\S]{0,240}?<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([^<]+)<\/a>/i.exec(
          bodyText.slice(0, 250_000),
        ) ||
        /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]+rel=["']bookmark["'][^>]*>([^<]+)<\/a>/i.exec(
          bodyText.slice(0, 250_000),
        );
      if (postLinkMatch?.[1]) {
        const postUrl = postLinkMatch[1];
        const postTitle = postLinkMatch[2] || '';
        const postBuf = await safeFetchBuffer(postUrl);
        targetHtml = postBuf.toString('utf-8');
        contextText = `${postUrl}\n${postTitle}\n`;
      }

      const imgLinks = collectImageUrls(targetHtml);
      if (imgLinks.length === 0) {
        throw new Error('No valid .jpg/.png/.webp image links found on the page (or latest post).');
      }

      // Prefer rate-named uploads, wp-content/uploads, and newest YYYY/MM path (tie-break: keep first main post image)
      const scored = imgLinks.map((u, idx) => {
        const ym = /\/(20\d{2})\/(\d{2})\//.exec(u);
        const wpBoost = u.includes('/wp-content/uploads/') ? 1_000_000 : 0;
        const rateBoost = /(?:power-rate|rate|bill|kwh|tariff)/i.test(u) ? 500_000 : 0;
        const unbundledPenalty = /unbundled/i.test(u) ? -100_000 : 0;
        const score =
          wpBoost + rateBoost + unbundledPenalty + (ym ? Number(ym[1]) * 100 + Number(ym[2]) : 0);
        return {url: u, score, idx};
      });
      scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
      const newestImageUrl = scored[0].url;

      if (!forceOcr && newestImageUrl === watcher.last_seen_asset_url) {
        db.prepare(
          "UPDATE watchers SET last_checked_at = datetime('now'), last_error = '', updated_at = datetime('now') WHERE id = ?",
        ).run(watcher.id);
        return {ok: true, detail: 'No new rate image posted yet.'};
      }

      const imgBuf = await safeFetchBuffer(newestImageUrl, 6 * 1024 * 1024, 12_000);
      const ocr = await runOcrOnImageBuffer(imgBuf);
      const candidateVal = ocr.text
        ? extractRateFromOcrText(
            ocr.text,
            watcher.value_selector,
            watcher.fallback_selector,
          )
        : null;
      const period = extractPeriodFromText(
        `${contextText}${newestImageUrl}\n${ocr.text}`,
        watcher.period_selector,
      );

      db.prepare(
        "UPDATE watchers SET last_seen_asset_url = ?, last_checked_at = datetime('now'), last_error = ?, consecutive_failures = 0, updated_at = datetime('now') WHERE id = ?",
      ).run(newestImageUrl, ocr.error || '', watcher.id);

      // OCR always queues for Double-Check when require_review=1 or when OCR couldn't confidently read a bounded number
      const boundErr =
        candidateVal !== null ? checkSanityBounds(watcher, candidateVal) : 'OCR needs confirmation';

      if (watcher.require_review || boundErr !== null || candidateVal === null) {
        db.prepare(
          `
          INSERT INTO watcher_reviews (watcher_id, candidate_value, candidate_period, asset_url, raw_ocr_text)
          VALUES (?, ?, ?, ?, ?)
        `,
        ).run(
          watcher.id,
          boundErr === null ? candidateVal : null,
          period,
          newestImageUrl,
          (ocr.text || ocr.error || 'No text extracted').slice(0, 4000),
        );
        notifier?.notifyAsync(
          'review',
          `${watcher.name}: New Rate Poster Detected`,
          `New image found (${period}). OCR candidate: ${candidateVal ?? 'manual check needed'}. Open Double-Check Queue to verify.`,
          'info',
        );
        return {
          ok: true,
          reviewQueued: true,
          detail: `New poster queued for double-check (${period}).`,
        };
      }

      recordWatcherHistoryPoint(db, watcher.id, period, candidateVal, newestImageUrl);
      return {
        ok: true,
        detail: `OCR extracted ${watcher.prefix}${candidateVal}${watcher.suffix} (${period}).`,
      };
    }

    return {ok: true, detail: 'No action.'};
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Poll failed.';
    db.prepare(
      `
      UPDATE watchers
      SET status = 'needs_attention',
          last_error = ?,
          consecutive_failures = COALESCE(consecutive_failures, 0) + 1,
          last_checked_at = datetime('now'),
          updated_at = datetime('now')
      WHERE id = ?
    `,
    ).run(errMsg.slice(0, 400), watcher.id);

    // #13 Watcher Health Auto-Alert: escalate after 3 consecutive scrape failures (and every 6th thereafter)
    const row = db
      .prepare('SELECT consecutive_failures FROM watchers WHERE id = ?')
      .get(watcher.id) as {consecutive_failures: number} | undefined;
    const failCount = row?.consecutive_failures ?? 1;
    if (failCount === 3 || (failCount > 3 && failCount % 6 === 0)) {
      notifier?.notifyAsync(
        'review',
        `[ALERT] ${watcher.name} Failed ${failCount}x In A Row`,
        `Utility source may have changed its HTML or API layout (${watcher.source_url}). Last error: ${errMsg.slice(0, 220)}`,
        'warning',
      );
    }
    return {ok: false, detail: errMsg};
  }
}

let pollingInFlight = false;

export async function pollDueWatchers(
  db: DbClient,
  notifier?: AppriseNotifier,
): Promise<number> {
  if (pollingInFlight) return 0;
  pollingInFlight = true;
  try {
    const active = db
      .prepare(
        `
        SELECT * FROM watchers
        WHERE status != 'paused' AND extractor_type != 'manual' AND source_url != ''
      `,
      )
      .all() as unknown as WatcherRow[];

    const nowMs = Date.now();
    let polled = 0;
    for (const w of active) {
      const intervalMs = Math.max(1, w.poll_interval_hours || 24) * 3600 * 1000;
      const lastMs = w.last_checked_at
        ? new Date(w.last_checked_at.replace(' ', 'T') + 'Z').getTime()
        : 0;
      if (!lastMs || Number.isNaN(lastMs) || nowMs - lastMs >= intervalMs) {
        await pollWatcher(db, w, notifier, false);
        polled += 1;
      }
    }
    return polled;
  } finally {
    pollingInFlight = false;
  }
}
