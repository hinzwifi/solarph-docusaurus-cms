import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type StatementSync} from 'node:sqlite';

export type UserRole = 'admin' | 'moderator' | 'contributor';

export interface DbClient {
  raw: DatabaseSync;
  exec: (sql: string) => void;
  prepare: (sql: string) => StatementSync;
  transaction: <T>(fn: () => T) => () => T;
  checkpoint: () => void;
  close: () => void;
}

export function initDatabase(dbPath: string): DbClient {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, {recursive: true});

  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA synchronous = NORMAL;');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec('PRAGMA busy_timeout = 5000;');
  raw.exec('PRAGMA temp_store = MEMORY;');
  raw.exec('PRAGMA cache_size = -16000;');

  // Restrict DB file permissions to owner read/write only
  try {
    fs.chmodSync(dbPath, 0o600);
  } catch {
    // Ignore on platforms/filesystems without POSIX chmod
  }

  const db: DbClient = {
    raw,
    exec: (sql: string) => raw.exec(sql),
    prepare: (sql: string) => raw.prepare(sql),
    transaction: <T>(fn: () => T) => {
      return () => {
        raw.exec('BEGIN IMMEDIATE');
        try {
          const result = fn();
          raw.exec('COMMIT');
          return result;
        } catch (err) {
          raw.exec('ROLLBACK');
          throw err;
        }
      };
    },
    checkpoint: () => {
      try {
        raw.exec('PRAGMA optimize;');
        raw.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // Ignore on :memory: or read-only DB
      }
    },
    close: () => {
      try {
        raw.exec('PRAGMA optimize;');
        raw.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // Ignore on :memory:
      }
      raw.close();
    },
  };

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'moderator', 'contributor')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_digest TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_digest);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS content_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      directory TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      default_view TEXT NOT NULL DEFAULT 'table' CHECK(default_view IN ('table', 'grid', 'kanban')),
      schema_json TEXT NOT NULL DEFAULT '[]',
      searchable_fields_json TEXT NOT NULL DEFAULT '["title","excerpt","body_mdx"]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_type_id INTEGER NOT NULL REFERENCES content_types(id) ON DELETE CASCADE,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body_mdx TEXT NOT NULL DEFAULT '',
      frontmatter_json TEXT NOT NULL DEFAULT '{}',
      file_path TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_approval', 'scheduled', 'published', 'rejected')),
      author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      review_notes TEXT NOT NULL DEFAULT '',
      comments_enabled INTEGER NOT NULL DEFAULT 1,
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_posts_type ON posts(content_type_id);
    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
    CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);

    CREATE TABLE IF NOT EXISTS post_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body_mdx TEXT NOT NULL DEFAULT '',
      frontmatter_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'draft',
      edited_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      edit_summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_revisions_post ON post_revisions(post_id);

    CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
      title,
      excerpt,
      body_mdx,
      slug,
      content='posts',
      content_rowid='id',
      tokenize='porter unicode61'
    );

    CREATE TRIGGER IF NOT EXISTS posts_ai AFTER INSERT ON posts BEGIN
      INSERT INTO posts_fts(rowid, title, excerpt, body_mdx, slug)
      VALUES (new.id, new.title, new.excerpt, new.body_mdx, new.slug);
    END;

    CREATE TRIGGER IF NOT EXISTS posts_ad AFTER DELETE ON posts BEGIN
      INSERT INTO posts_fts(posts_fts, rowid, title, excerpt, body_mdx, slug)
      VALUES ('delete', old.id, old.title, old.excerpt, old.body_mdx, old.slug);
    END;

    CREATE TRIGGER IF NOT EXISTS posts_au AFTER UPDATE ON posts BEGIN
      INSERT INTO posts_fts(posts_fts, rowid, title, excerpt, body_mdx, slug)
      VALUES ('delete', old.id, old.title, old.excerpt, old.body_mdx, old.slug);
      INSERT INTO posts_fts(rowid, title, excerpt, body_mdx, slug)
      VALUES (new.id, new.title, new.excerpt, new.body_mdx, new.slug);
    END;

    CREATE TABLE IF NOT EXISTS media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      storage_provider TEXT NOT NULL CHECK(storage_provider IN ('local', 's3', 'r2')),
      storage_key TEXT NOT NULL,
      url TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_media_provider ON media(storage_provider);

    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK(action IN ('publish', 'unpublish')),
      schedule_type TEXT NOT NULL CHECK(schedule_type IN ('once', 'recurring')),
      run_at TEXT,
      cron_expr TEXT,
      last_run_at TEXT,
      next_run_at TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed', 'paused')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_schedules_status ON schedules(status);

    CREATE TABLE IF NOT EXISTS permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('admin', 'moderator', 'contributor')),
      content_type_id INTEGER REFERENCES content_types(id) ON DELETE CASCADE,
      can_create INTEGER NOT NULL DEFAULT 1,
      can_read INTEGER NOT NULL DEFAULT 1,
      can_update INTEGER NOT NULL DEFAULT 1,
      can_delete INTEGER NOT NULL DEFAULT 0,
      can_publish INTEGER NOT NULL DEFAULT 0,
      can_moderate INTEGER NOT NULL DEFAULT 0,
      UNIQUE(role, content_type_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      author_email TEXT NOT NULL DEFAULT '',
      avatar_seed TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('approved', 'pending', 'spam')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);

    CREATE TABLE IF NOT EXISTS comment_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      voter_seed TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(comment_id, voter_seed)
    );
    CREATE INDEX IF NOT EXISTS idx_comment_likes_comment ON comment_likes(comment_id);

    CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      path TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('page_view', 'search', 'comment')),
      query TEXT NOT NULL DEFAULT '',
      referrer TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at);
    CREATE INDEX IF NOT EXISTS idx_analytics_type ON analytics_events(event_type);

    CREATE TABLE IF NOT EXISTS cms_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_username TEXT NOT NULL DEFAULT 'system',
      actor_role TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

    CREATE TABLE IF NOT EXISTS post_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      voter_seed TEXT NOT NULL,
      helpful INTEGER NOT NULL CHECK(helpful IN (0, 1)),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, voter_seed)
    );
    CREATE INDEX IF NOT EXISTS idx_feedback_post ON post_feedback(post_id);

    CREATE TABLE IF NOT EXISTS muted_seeds (
      seed TEXT PRIMARY KEY,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS redirects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_path TEXT NOT NULL UNIQUE,
      to_path TEXT NOT NULL,
      status_code INTEGER NOT NULL DEFAULT 301,
      hits INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS post_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      content_type_id INTEGER REFERENCES content_types(id) ON DELETE SET NULL,
      body_mdx TEXT NOT NULL DEFAULT '',
      frontmatter_json TEXT NOT NULL DEFAULT '{}',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_digest TEXT NOT NULL UNIQUE,
      scopes TEXT NOT NULL DEFAULT 'read',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      last_used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS passkeys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      transports TEXT NOT NULL DEFAULT '[]',
      name TEXT NOT NULL DEFAULT 'Passkey',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS watchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      group_slug TEXT NOT NULL DEFAULT 'default',
      source_url TEXT NOT NULL DEFAULT '',
      display_url TEXT NOT NULL DEFAULT '',
      extractor_type TEXT NOT NULL DEFAULT 'manual'
        CHECK(extractor_type IN ('json_path', 'html_regex', 'html_image_ocr', 'manual')),
      value_selector TEXT NOT NULL DEFAULT '',
      fallback_selector TEXT NOT NULL DEFAULT '',
      period_selector TEXT NOT NULL DEFAULT '',
      prefix TEXT NOT NULL DEFAULT '',
      suffix TEXT NOT NULL DEFAULT '',
      decimals INTEGER NOT NULL DEFAULT 2,
      min_value REAL,
      max_value REAL,
      require_review INTEGER NOT NULL DEFAULT 0,
      poll_interval_hours INTEGER NOT NULL DEFAULT 24,
      last_seen_asset_url TEXT NOT NULL DEFAULT '',
      current_value REAL,
      previous_value REAL,
      current_period TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active'
        CHECK(status IN ('active', 'needs_attention', 'paused')),
      last_checked_at TEXT,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS watcher_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      watcher_id INTEGER NOT NULL REFERENCES watchers(id) ON DELETE CASCADE,
      period_label TEXT NOT NULL,
      numeric_value REAL NOT NULL,
      proof_url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(watcher_id, period_label)
    );
    CREATE INDEX IF NOT EXISTS idx_watcher_history_wid ON watcher_history(watcher_id, period_label);

    CREATE TABLE IF NOT EXISTS watcher_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      watcher_id INTEGER NOT NULL REFERENCES watchers(id) ON DELETE CASCADE,
      candidate_value REAL,
      candidate_period TEXT NOT NULL DEFAULT '',
      asset_url TEXT NOT NULL DEFAULT '',
      raw_ocr_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending', 'approved', 'dismissed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS watcher_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider_name TEXT NOT NULL,
      website_url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      requester_ip TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending', 'added', 'dismissed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe additive migrations for existing SQLite databases
  const commentCols = db
    .prepare('PRAGMA table_info(comments)')
    .all() as {name: string}[];
  if (!commentCols.some((c) => c.name === 'parent_id')) {
    db.exec('ALTER TABLE comments ADD COLUMN parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE;');
  }
  if (!commentCols.some((c) => c.name === 'avatar_seed')) {
    db.exec("ALTER TABLE comments ADD COLUMN avatar_seed TEXT NOT NULL DEFAULT '';");
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);');

  const ctCols = db
    .prepare('PRAGMA table_info(content_types)')
    .all() as {name: string}[];
  if (!ctCols.some((c) => c.name === 'position')) {
    db.exec('ALTER TABLE content_types ADD COLUMN position INTEGER NOT NULL DEFAULT 0;');
    db.exec('UPDATE content_types SET position = id + 1 WHERE position = 0;');
  }

  // Additive migrations for 2FA, sessions metadata, comment moderation & preview tokens
  const userCols = db.prepare('PRAGMA table_info(users)').all() as {name: string}[];
  if (!userCols.some((c) => c.name === 'totp_secret')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_secret TEXT;');
  }
  if (!userCols.some((c) => c.name === 'totp_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;');
  }

  const sessCols = db.prepare('PRAGMA table_info(sessions)').all() as {name: string}[];
  if (!sessCols.some((c) => c.name === 'user_agent')) {
    db.exec("ALTER TABLE sessions ADD COLUMN user_agent TEXT NOT NULL DEFAULT '';");
  }
  if (!sessCols.some((c) => c.name === 'ip_address')) {
    db.exec("ALTER TABLE sessions ADD COLUMN ip_address TEXT NOT NULL DEFAULT '';");
  }

  if (!commentCols.some((c) => c.name === 'is_pinned')) {
    db.exec('ALTER TABLE comments ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;');
  }
  if (!commentCols.some((c) => c.name === 'is_staff')) {
    db.exec('ALTER TABLE comments ADD COLUMN is_staff INTEGER NOT NULL DEFAULT 0;');
  }
  if (!commentCols.some((c) => c.name === 'report_count')) {
    db.exec('ALTER TABLE comments ADD COLUMN report_count INTEGER NOT NULL DEFAULT 0;');
  }

  const postCols = db.prepare('PRAGMA table_info(posts)').all() as {name: string}[];
  if (!postCols.some((c) => c.name === 'preview_token')) {
    db.exec('ALTER TABLE posts ADD COLUMN preview_token TEXT;');
  }
  if (!postCols.some((c) => c.name === 'locale')) {
    db.exec("ALTER TABLE posts ADD COLUMN locale TEXT NOT NULL DEFAULT 'en';");
  }

  const mediaCols = db.prepare('PRAGMA table_info(media)').all() as {name: string}[];
  if (!mediaCols.some((c) => c.name === 'thumb_url')) {
    db.exec("ALTER TABLE media ADD COLUMN thumb_url TEXT NOT NULL DEFAULT '';");
  }

  const analyticsCols = db
    .prepare('PRAGMA table_info(analytics_events)')
    .all() as {name: string}[];
  if (!analyticsCols.some((c) => c.name === 'results_count')) {
    db.exec('ALTER TABLE analytics_events ADD COLUMN results_count INTEGER NOT NULL DEFAULT 0;');
  }

  // #4 Reusable Content Snippets & #9 Glossary Terms
  db.exec(`
    CREATE TABLE IF NOT EXISTS snippets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      content_mdx TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS glossary_terms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      term TEXT NOT NULL UNIQUE,
      definition TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // #13 Watcher consecutive failure tracking for scrape auto-alerts
  const watcherCols = db
    .prepare('PRAGMA table_info(watchers)')
    .all() as {name: string}[];
  if (watcherCols.length > 0 && !watcherCols.some((c) => c.name === 'consecutive_failures')) {
    db.exec('ALTER TABLE watchers ADD COLUMN consecutive_failures INTEGER NOT NULL DEFAULT 0;');
  }

  seedDefaults(db);
  return db;
}

function seedDefaults(db: DbClient): void {
  const existingTypes = db
    .prepare('SELECT COUNT(*) as count FROM content_types')
    .get() as {count: number};

  if (existingTypes.count === 0) {
    const insertType = db.prepare(`
      INSERT INTO content_types (slug, name, directory, description, default_view, schema_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const defaultSchema = JSON.stringify([
      {name: 'sidebar_position', label: 'Sidebar Position', type: 'number', required: false},
      {name: 'tags', label: 'Tags', type: 'tags', required: false},
      {name: 'description', label: 'SEO Description', type: 'string', required: false},
    ]);

    const defaults = [
      ['getting-started', 'Getting Started', '01-getting-started', 'Quick start guides and core concepts', 'table'],
      ['guides', 'Guides & Tutorials', '02-guides', 'Step-by-step tutorials and how-to articles', 'table'],
      ['reference', 'Reference', '03-reference', 'Technical specifications, APIs, and FAQs', 'table'],
      ['general-docs', 'General Docs', '', 'Root-level Docusaurus documentation pages', 'table'],
    ];

    const seedTx = db.transaction(() => {
      for (const [slug, name, directory, description, defaultView] of defaults) {
        insertType.run(slug, name, directory, description, defaultView, defaultSchema);
      }

      const types = db.prepare('SELECT id FROM content_types').all() as {id: number}[];
      const insertPerm = db.prepare(`
        INSERT OR IGNORE INTO permissions
          (role, content_type_id, can_create, can_read, can_update, can_delete, can_publish, can_moderate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const ct of types) {
        insertPerm.run('admin', ct.id, 1, 1, 1, 1, 1, 1);
        insertPerm.run('moderator', ct.id, 1, 1, 1, 1, 1, 1);
        insertPerm.run('contributor', ct.id, 1, 1, 1, 0, 0, 0);
      }
    });
    seedTx();
  }

  const upsertSetting = db.prepare(`
    INSERT OR IGNORE INTO cms_settings (key, value_json) VALUES (?, ?)
  `);
  upsertSetting.run(
    'site',
    JSON.stringify({
      siteName: 'Docusaurus CMS',
      defaultView: 'table',
      commentsDefaultEnabled: true,
      autoSyncDocs: true,
      searchHighlight: true,
    }),
  );
}
