import type {DbClient} from '../db/database.js';
import {assertSafeExternalUrl, type SecretBox} from './crypto.js';

export interface AppriseConfig {
  enabled: boolean;
  apiUrl: string;
  urls: string;
  notifyOnSubmission: boolean;
  notifyOnReview: boolean;
  notifyOnComment: boolean;
}

export class AppriseNotifier {
  private readonly db: DbClient;
  private readonly secretBox?: SecretBox;

  constructor(db: DbClient, secretBox?: SecretBox) {
    this.db = db;
    this.secretBox = secretBox;
  }

  getConfig(maskSecrets = false): AppriseConfig {
    const row = this.db
      .prepare("SELECT value_json FROM cms_settings WHERE key = 'apprise'")
      .get() as {value_json: string} | undefined;

    let saved: Partial<AppriseConfig> = {};
    if (row) {
      try {
        saved = JSON.parse(row.value_json) as Partial<AppriseConfig>;
      } catch {
        saved = {};
      }
    }

    const apiUrl = (saved.apiUrl || process.env.APPRISE_API_URL || '').trim();
    const rawUrls = saved.urls
      ? this.secretBox
        ? this.secretBox.decrypt(saved.urls)
        : saved.urls
      : process.env.APPRISE_URLS || '';
    const urls = rawUrls.trim();

    return {
      enabled:
        saved.enabled !== undefined
          ? Boolean(saved.enabled)
          : Boolean(apiUrl && urls),
      apiUrl,
      urls: maskSecrets && urls ? '••••••••' : urls,
      notifyOnSubmission: saved.notifyOnSubmission ?? true,
      notifyOnReview: saved.notifyOnReview ?? true,
      notifyOnComment: saved.notifyOnComment ?? true,
    };
  }

  async send(
    title: string,
    body: string,
    type: 'info' | 'success' | 'warning' | 'failure' = 'info',
    force = false,
  ): Promise<{ok: boolean; detail: string}> {
    const cfg = this.getConfig();
    if (!force && !cfg.enabled) {
      return {ok: false, detail: 'Apprise notifications are disabled.'};
    }
    if (!cfg.apiUrl || !cfg.urls) {
      return {
        ok: false,
        detail: 'Configure Apprise API URL and at least one Apprise notification URL.',
      };
    }

    let safeApiUrl = '';
    try {
      safeApiUrl = assertSafeExternalUrl(cfg.apiUrl, 'Apprise API URL');
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : 'Blocked Apprise URL.',
      };
    }

    const endpoint = safeApiUrl.endsWith('/notify')
      ? safeApiUrl
      : `${safeApiUrl.replace(/\/$/, '')}/notify`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          urls: cfg.urls,
          title,
          body,
          type,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          ok: false,
          detail: `Apprise returned HTTP ${res.status}: ${text.slice(0, 160)}`,
        };
      }
      return {ok: true, detail: 'Notification delivered via Apprise.'};
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : 'Failed to reach Apprise API.',
      };
    }
  }

  notifyAsync(
    event: 'submission' | 'review' | 'comment' | 'security',
    title: string,
    body: string,
    type: 'info' | 'success' | 'warning' = 'info',
  ): void {
    const cfg = this.getConfig();
    if (!cfg.enabled) return;
    if (event === 'submission' && !cfg.notifyOnSubmission) return;
    if (event === 'review' && !cfg.notifyOnReview) return;
    if (event === 'comment' && !cfg.notifyOnComment) return;
    void this.send(title, body, type).catch(() => {});
  }
}
