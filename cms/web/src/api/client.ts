export type UserRole = 'admin' | 'moderator' | 'contributor';

export interface User {
  id: number;
  username: string;
  email?: string;
  role: UserRole;
  is_active?: number;
  created_at?: string;
}

export interface ContentType {
  id: number;
  slug: string;
  name: string;
  directory: string;
  description: string;
  default_view: 'table' | 'grid' | 'kanban';
  schema_json: string;
  searchable_fields_json: string;
  post_count?: number;
}

export interface Post {
  id: number;
  content_type_id: number;
  content_type_name?: string;
  content_type_slug?: string;
  slug: string;
  title: string;
  excerpt: string;
  body_mdx: string;
  frontmatter_json: string;
  file_path: string;
  status: 'draft' | 'pending_approval' | 'scheduled' | 'published' | 'rejected';
  author_id: number | null;
  author_username?: string | null;
  reviewer_id?: number | null;
  reviewer_username?: string | null;
  review_notes: string;
  comments_enabled: number;
  locale?: string;
  comment_count?: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  snippet?: string;
}

export interface PostRevision {
  id: number;
  post_id: number;
  title: string;
  excerpt: string;
  body_mdx: string;
  frontmatter_json: string;
  status: string;
  edited_by: number | null;
  edited_by_username?: string | null;
  edit_summary: string;
  created_at: string;
}

export interface HomepageSectionConfig {
  id: 'hero' | 'features' | 'latestDocs' | 'quickLinks';
  enabled: boolean;
}

export interface SiteBranding {
  title: string;
  tagline: string;
  navbarTitle: string;
  logoUrl: string;
  footerCopyright: string;
  primaryColor?: string;
  defaultColorMode?: 'light' | 'dark';
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementBg?: string;
  announcementTextColor?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroPrimaryBtnLabel?: string;
  heroPrimaryBtnTo?: string;
  heroSecondaryBtnLabel?: string;
  heroSecondaryBtnTo?: string;
  featureCards?: {title: string; description: string}[];
  quickLinks?: {label: string; to: string}[];
  homepageSections?: HomepageSectionConfig[];
  customCss?: string;
  analyticsScriptUrl?: string;
  analyticsDomain?: string;
  locales?: string[];
}

export interface AppriseSettings {
  enabled: boolean;
  apiUrl: string;
  urls: string;
  notifyOnSubmission: boolean;
  notifyOnReview: boolean;
  notifyOnComment: boolean;
}

export interface MediaItem {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  storage_provider: 'local' | 's3' | 'r2';
  storage_key: string;
  url: string;
  thumb_url?: string;
  alt_text: string;
  uploaded_by_username?: string;
  created_at: string;
}

export interface ScheduleItem {
  id: number;
  post_id: number;
  post_title?: string;
  post_slug?: string;
  post_status?: string;
  action: 'publish' | 'unpublish';
  schedule_type: 'once' | 'recurring';
  run_at: string | null;
  cron_expr: string | null;
  last_run_at: string | null;
  next_run_at: string | null;
  status: 'active' | 'completed' | 'paused';
  created_by_username?: string;
}

export interface PermissionRow {
  id: number;
  role: UserRole;
  content_type_id: number;
  content_type_name: string;
  content_type_slug: string;
  can_create: number;
  can_read: number;
  can_update: number;
  can_delete: number;
  can_publish: number;
  can_moderate: number;
}

export interface CommentItem {
  id: number;
  post_id: number;
  parent_id?: number | null;
  post_title?: string;
  post_slug?: string;
  comments_enabled?: number;
  like_count?: number;
  author_name: string;
  avatar_seed?: string;
  author_email?: string;
  body: string;
  status: 'approved' | 'pending' | 'spam';
  is_pinned?: number;
  is_staff?: number;
  report_count?: number;
  created_at: string;
}

export interface RedirectRule {
  id: number;
  from_path: string;
  to_path: string;
  status_code: number;
  hits: number;
  created_at: string;
}

export interface PostTemplate {
  id: number;
  name: string;
  description: string;
  content_type_id: number | null;
  body_mdx: string;
  frontmatter_json: string;
  created_at: string;
}

export interface SessionInfo {
  id: number;
  user_agent: string;
  ip_address: string;
  created_at: string;
  expires_at: string;
  is_current: boolean;
}

export interface ApiKeyInfo {
  id: number;
  name: string;
  key_prefix: string;
  scopes: string;
  last_used_at: string | null;
  created_at: string;
}

export interface BrokenLinkIssue {
  post_id: number;
  post_title: string;
  type: 'broken_image' | 'broken_link';
  target: string;
}

export interface SnippetItem {
  id: number;
  slug: string;
  name: string;
  description: string;
  content_mdx: string;
  created_at: string;
  updated_at: string;
}

export interface GlossaryItem {
  id: number;
  term: string;
  definition: string;
  category: string;
  url: string;
  created_at?: string;
}

export interface SystemHealth {
  status: string;
  dbOk: boolean;
  dbSizeKb?: number;
  buildReady: boolean;
  building: boolean;
  hasPreviousBuild: boolean;
  activeBuildSlot?: string;
  lastBuildDurationMs?: number | null;
  lastBuildSuccessAt?: string | null;
  htmlCacheEntries?: number;
  apiCacheEntries?: number;
  storage: string;
  freeDiskMb: number | null;
  memoryRssMb: number;
  uptimeSeconds: number;
  timestamp: string;
}

export interface WatcherItem {
  id: number;
  slug: string;
  name: string;
  group_slug: string;
  source_url: string;
  display_url: string;
  extractor_type: 'json_path' | 'html_regex' | 'html_image_ocr' | 'manual';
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
  current_value: number | null;
  previous_value: number | null;
  current_period: string;
  status: 'active' | 'needs_attention' | 'paused';
  last_checked_at: string | null;
  last_error: string;
  history_count?: number;
  pending_reviews?: number;
}

export interface WatcherHistoryItem {
  id: number;
  watcher_id: number;
  period_label: string;
  numeric_value: number;
  proof_url: string;
  notes: string;
  recorded_at: string;
}

export interface WatcherReviewItem {
  id: number;
  watcher_id: number;
  watcher_name: string;
  watcher_slug: string;
  prefix: string;
  suffix: string;
  candidate_value: number | null;
  candidate_period: string;
  asset_url: string;
  raw_ocr_text: string;
  status: string;
  created_at: string;
}

export interface WatcherRequestItem {
  id: number;
  provider_name: string;
  website_url: string;
  notes: string;
  status: 'pending' | 'added' | 'dismissed';
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  actor_username: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  created_at: string;
}

export interface BackupItem {
  filename: string;
  size_bytes: number;
  sha256?: string;
  created_at: string;
}

export interface AnalyticsSummary {
  totals: {
    posts: number;
    published: number;
    pendingApprovals: number;
    scheduled: number;
    media: number;
    comments: number;
    pageViews: number;
    searches: number;
    users: number;
  };
  dailyViews: {day: string; count: number}[];
  topPaths: {path: string; views: number}[];
  topReferrers?: {referrer: string; views: number}[];
  topSearches: {query: string; count: number}[];
  zeroResultSearches?: {query: string; count: number; last_seen: string}[];
  feedback?: {
    helpfulCount: number;
    notHelpfulCount: number;
    recentNotes: {
      id: number;
      helpful: number;
      note: string;
      created_at: string;
      post_title: string;
      post_slug: string;
    }[];
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init.body instanceof FormData ? {} : {'Content-Type': 'application/json'}),
      ...(init.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as {error?: string}).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  setupStatus: () =>
    request<{hasUsers: boolean; userCount: number; registrationEnabled?: boolean}>(
      '/auth/setup-status',
    ),
  register: (payload: {username: string; email: string; password: string}) =>
    request<{user: User; message: string}>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: {identifier: string; password: string; totpCode?: string}) =>
    request<{user?: User; requires2fa?: boolean}>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ok: boolean}>('/auth/logout', {method: 'POST'}),
  me: () => request<{user: User; permissions: PermissionRow[]}>('/auth/me'),
  setup2fa: () =>
    request<{secret: string; otpauthUrl: string; qrDataUrl: string}>('/auth/2fa/setup', {
      method: 'POST',
    }),
  enable2fa: (code: string) =>
    request<{ok: boolean}>('/auth/2fa/enable', {
      method: 'POST',
      body: JSON.stringify({code}),
    }),
  disable2fa: (password: string) =>
    request<{ok: boolean}>('/auth/2fa/disable', {
      method: 'POST',
      body: JSON.stringify({password}),
    }),
  listSessions: () => request<{sessions: SessionInfo[]}>('/auth/sessions'),
  revokeSession: (id: number) =>
    request<{ok: boolean}>(`/auth/sessions/${id}`, {method: 'DELETE'}),
  revokeOtherSessions: () =>
    request<{ok: boolean}>('/auth/sessions/revoke-others', {method: 'POST'}),

  // Users
  listUsers: () => request<{users: User[]}>('/users'),
  updateUserRole: (id: number, role: 'moderator' | 'contributor') =>
    request<{user: User}>(`/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({role}),
    }),
  transferAdmin: (payload: {
    targetUserId: number;
    currentPassword: string;
    newRoleForSelf: 'moderator' | 'contributor';
  }) =>
    request<{ok: boolean}>('/users/transfer-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Content types
  listContentTypes: () => request<{contentTypes: ContentType[]}>('/content-types'),
  createContentType: (payload: Partial<ContentType>) =>
    request<{contentType: ContentType}>('/content-types', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateContentType: (id: number, payload: Partial<ContentType>) =>
    request<{contentType: ContentType}>(`/content-types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteContentType: (id: number) =>
    request<{ok: boolean}>(`/content-types/${id}`, {method: 'DELETE'}),
  reorderContentTypes: (ids: number[]) =>
    request<{ok: boolean}>('/content-types/reorder', {
      method: 'POST',
      body: JSON.stringify({ids}),
    }),
  reorderPosts: (ids: number[]) =>
    request<{ok: boolean}>('/posts/reorder', {
      method: 'POST',
      body: JSON.stringify({ids}),
    }),

  // Posts
  listPosts: (params?: URLSearchParams) =>
    request<{posts: Post[]}>(`/posts${params ? `?${params.toString()}` : ''}`),
  getPost: (id: number) => request<{post: Post}>(`/posts/${id}`),
  createPost: (payload: Record<string, unknown>) =>
    request<{post: Post; notice?: string}>('/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePost: (id: number, payload: Record<string, unknown>) =>
    request<{post: Post}>(`/posts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  submitPost: (id: number) =>
    request<{post: Post}>(`/posts/${id}/submit`, {method: 'POST'}),
  reviewPost: (
    id: number,
    decision: 'approve_publish' | 'approve_include' | 'reject',
    review_notes: string,
  ) =>
    request<{post: Post}>(`/posts/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({decision, review_notes}),
    }),
  deletePost: (id: number) =>
    request<{ok: boolean}>(`/posts/${id}`, {method: 'DELETE'}),
  listRevisions: (postId: number) =>
    request<{revisions: PostRevision[]}>(`/posts/${postId}/revisions`),
  restoreRevision: (postId: number, revId: number) =>
    request<{post: Post}>(`/posts/${postId}/revisions/${revId}/restore`, {
      method: 'POST',
    }),

  // Search
  search: (params: URLSearchParams) =>
    request<{
      query: string;
      total: number;
      results: Post[];
      facets: {
        contentTypes: {slug: string; name: string; count: number}[];
        statuses: {status: string; count: number}[];
      };
    }>(`/search?${params.toString()}`),

  // Media
  listMedia: (params?: URLSearchParams) =>
    request<{
      media: MediaItem[];
      storage: {active: string; configured: Record<string, boolean>};
    }>(`/media${params ? `?${params.toString()}` : ''}`),
  uploadMedia: (files: File[], provider?: string) => {
    const fd = new FormData();
    for (const f of files) fd.append('files', f);
    if (provider) fd.append('provider', provider);
    return request<{media: MediaItem[]}>('/media/upload', {
      method: 'POST',
      body: fd,
    });
  },
  bulkDeleteMedia: (ids: number[]) =>
    request<{ok: boolean; deleted: number}>('/media/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ids}),
    }),

  // Schedules
  listSchedules: () => request<{schedules: ScheduleItem[]}>('/schedules'),
  createSchedule: (payload: Record<string, unknown>) =>
    request<{schedule: ScheduleItem}>('/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleSchedule: (id: number, status: 'active' | 'paused') =>
    request<{schedule: ScheduleItem}>(`/schedules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({status}),
    }),
  deleteSchedule: (id: number) =>
    request<{ok: boolean}>(`/schedules/${id}`, {method: 'DELETE'}),
  runSchedulesNow: () =>
    request<{ok: boolean; executed: number}>('/schedules/run-now', {method: 'POST'}),

  // Permissions
  listPermissions: () => request<{permissions: PermissionRow[]}>('/permissions'),
  updatePermission: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/permissions', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Comments
  listComments: (postId?: number) =>
    request<{comments: CommentItem[]}>(
      postId ? `/comments?post_id=${postId}` : '/comments',
    ),
  updateCommentStatus: (id: number, status: 'approved' | 'pending' | 'spam') =>
    request<{comment: CommentItem}>(`/comments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({status}),
    }),
  deleteComment: (id: number) =>
    request<{ok: boolean}>(`/comments/${id}`, {method: 'DELETE'}),

  // Analytics & Settings
  analyticsSummary: () => request<AnalyticsSummary>('/analytics/summary'),
  getSettings: () =>
    request<{
      settings: Record<string, unknown>;
      apprise: AppriseSettings | null;
      storage: {active: string; configured: Record<string, boolean>};
    }>('/settings'),
  saveSettings: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testNotification: () =>
    request<{ok: boolean; detail: string}>('/notifications/test', {
      method: 'POST',
    }),
  listAuditLogs: (q = '') =>
    request<{logs: AuditLogItem[]}>(
      `/audit-logs${q ? `?q=${encodeURIComponent(q)}` : ''}`,
    ),
  listBackups: () => request<{backups: BackupItem[]}>('/backups'),
  createBackup: () =>
    request<{filename: string; size_bytes: number}>('/backups/create', {
      method: 'POST',
    }),

  // Docusaurus live rebuild & rollback
  docusaurusStatus: () =>
    request<{
      building: boolean;
      queued: boolean;
      debouncing?: boolean;
      minify?: boolean;
      hasPreviousBuild?: boolean;
      lastStartedAt: string | null;
      lastSuccessAt: string | null;
      lastDurationMs?: number | null;
      lastError: string | null;
      logs?: string[];
    }>('/docusaurus/status'),
  rebuildDocusaurus: (minify?: boolean) =>
    request<{building: boolean}>('/docusaurus/rebuild', {
      method: 'POST',
      body: JSON.stringify(typeof minify === 'boolean' ? {minify} : {}),
    }),
  cancelDocusaurusBuild: () =>
    request<{building: boolean}>('/docusaurus/cancel', {method: 'POST'}),
  rollbackDocusaurusBuild: () =>
    request<{building: boolean; hasPreviousBuild?: boolean}>('/docusaurus/rollback', {
      method: 'POST',
    }),
  validateMdx: (body_mdx: string) =>
    request<{
      valid: boolean;
      issues: {line: number; severity: 'error' | 'warning'; message: string}[];
    }>('/posts/validate-mdx', {
      method: 'POST',
      body: JSON.stringify({body_mdx}),
    }),
  getSeoSettings: () =>
    request<{robotsTxt: string; buildMinify: boolean; siteUrl: string}>('/seo/settings'),
  saveSeoSettings: (payload: {robotsTxt?: string; buildMinify?: boolean}) =>
    request<{ok: boolean}>('/seo/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getScheduleCalendar: (month: string) =>
    request<{month: string; events: ScheduleItem[]}>(
      `/schedules/calendar?month=${encodeURIComponent(month)}`,
    ),
  systemHealth: () => request<SystemHealth>('/health'),
  listSnippets: () => request<{snippets: SnippetItem[]}>('/snippets'),
  createSnippet: (payload: {name: string; slug?: string; description?: string; content_mdx: string}) =>
    request<{snippet: SnippetItem}>('/snippets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSnippet: (id: number, payload: {name: string; description?: string; content_mdx: string}) =>
    request<{snippet: SnippetItem}>(`/snippets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSnippet: (id: number) =>
    request<{ok: boolean}>(`/snippets/${id}`, {method: 'DELETE'}),
  listGlossary: () => request<{terms: GlossaryItem[]}>('/glossary'),
  createGlossaryTerm: (payload: {term: string; definition: string; category?: string; url?: string}) =>
    request<{term: GlossaryItem}>('/glossary', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGlossaryTerm: (id: number, payload: {term: string; definition: string; category?: string; url?: string}) =>
    request<{term: GlossaryItem}>(`/glossary/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteGlossaryTerm: (id: number) =>
    request<{ok: boolean}>(`/glossary/${id}`, {method: 'DELETE'}),

  // Extra Power Features (#2-#20)
  createPreviewToken: (postId: number) =>
    request<{token: string; previewUrl: string}>(`/posts/${postId}/preview-token`, {
      method: 'POST',
    }),
  togglePinComment: (id: number) =>
    request<{ok: boolean; is_pinned: boolean}>(`/comments/${id}/pin`, {
      method: 'PATCH',
    }),
  listMutedSeeds: () =>
    request<{muted: {seed: string; reason: string; created_at: string}[]}>('/comments/muted'),
  muteSeed: (seed: string, reason = '') =>
    request<{ok: boolean}>('/comments/muted', {
      method: 'POST',
      body: JSON.stringify({seed, reason}),
    }),
  unmuteSeed: (seed: string) =>
    request<{ok: boolean}>(`/comments/muted/${encodeURIComponent(seed)}`, {
      method: 'DELETE',
    }),
  listRedirects: () => request<{redirects: RedirectRule[]}>('/redirects'),
  createRedirect: (payload: {from_path: string; to_path: string; status_code: number}) =>
    request<{redirect: RedirectRule}>('/redirects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRedirect: (id: number) =>
    request<{ok: boolean}>(`/redirects/${id}`, {method: 'DELETE'}),
  restoreBackup: (filename: string) =>
    request<{ok: boolean; detail: string}>(`/backups/${encodeURIComponent(filename)}/restore`, {
      method: 'POST',
    }),
  listUnusedMedia: () =>
    request<{unused: MediaItem[]; totalMedia: number}>('/media/unused'),
  scanBrokenLinks: () =>
    request<{scannedPosts: number; issues: BrokenLinkIssue[]}>('/audit/broken-links'),
  listTemplates: () => request<{templates: PostTemplate[]}>('/templates'),
  createTemplate: (payload: {
    name: string;
    description: string;
    body_mdx: string;
    frontmatter_json: string;
    content_type_id?: number | null;
  }) =>
    request<{template: PostTemplate}>('/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTemplate: (id: number) =>
    request<{ok: boolean}>(`/templates/${id}`, {method: 'DELETE'}),
  clonePost: (postId: number) =>
    request<{post: Post}>(`/posts/${postId}/clone`, {method: 'POST'}),
  bulkPosts: (payload: {
    ids: number[];
    action: 'publish' | 'move' | 'comments_on' | 'comments_off' | 'delete';
    content_type_id?: number;
  }) =>
    request<{ok: boolean; affected: number}>('/posts/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listStalePosts: (days = 180) =>
    request<{days: number; stale: {id: number; title: string; slug: string; updated_at: string}[]}>(
      `/posts/stale?days=${days}`,
    ),
  listApiKeys: () => request<{apiKeys: ApiKeyInfo[]}>('/api-keys'),
  createApiKey: (name: string) =>
    request<{id: number; name: string; key_prefix: string; raw_key: string}>('/api-keys', {
      method: 'POST',
      body: JSON.stringify({name}),
    }),
  deleteApiKey: (id: number) =>
    request<{ok: boolean}>(`/api-keys/${id}`, {method: 'DELETE'}),

  // Server & Whitelabel Power Features (#1, #2, #4, #8, #9)
  getStorageConfig: () =>
    request<{
      config: {
        storageProvider: 'local' | 's3' | 'r2';
        s3: {
          bucket: string;
          region: string;
          endpoint: string;
          forcePathStyle: boolean;
          publicUrl: string;
          hasCredentials: boolean;
        };
        r2: {
          bucket: string;
          endpoint: string;
          publicUrl: string;
          hasCredentials: boolean;
        };
      };
    }>('/storage/config'),
  saveStorageConfig: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/storage/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testStorageConnection: (provider: 's3' | 'r2') =>
    request<{ok: boolean; detail: string}>('/storage/test', {
      method: 'POST',
      body: JSON.stringify({provider}),
    }),
  pushBackupToS3: (filename: string, provider: 's3' | 'r2' = 's3') =>
    request<{ok: boolean; key: string; detail: string}>(
      `/backups/${encodeURIComponent(filename)}/push-s3`,
      {
        method: 'POST',
        body: JSON.stringify({provider}),
      },
    ),
  getGitConfig: () =>
    request<{
      config: {
        enabled: boolean;
        repoUrl: string;
        branch: string;
        hasToken: boolean;
        authorName: string;
        authorEmail: string;
        autoPushOnPublish: boolean;
      };
    }>('/git/config'),
  saveGitConfig: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/git/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  gitPushNow: () => request<{ok: boolean; detail: string}>('/git/sync', {method: 'POST'}),
  gitPullNow: () => request<{ok: boolean; detail: string}>('/git/pull', {method: 'POST'}),
  getAiConfig: () =>
    request<{
      config: {
        enabled: boolean;
        provider: 'ollama' | 'openai';
        baseUrl: string;
        model: string;
        hasApiKey: boolean;
      };
    }>('/ai/config'),
  saveAiConfig: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/ai/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  aiAssist: (payload: {
    task: 'excerpt' | 'polish' | 'summarize' | 'outline';
    title: string;
    content: string;
  }) =>
    request<{result: string}>('/ai/assist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listPasskeys: () =>
    request<{passkeys: {id: number; name: string; credential_id: string; created_at: string}[]}>(
      '/auth/passkeys',
    ),
  deletePasskey: (id: number) =>
    request<{ok: boolean}>(`/auth/passkeys/${id}`, {method: 'DELETE'}),
  passkeyRegisterOptions: () =>
    request<{options: Record<string, unknown>}>('/auth/passkeys/register/options', {
      method: 'POST',
    }),
  passkeyRegisterVerify: (response: unknown, name: string) =>
    request<{ok: boolean}>('/auth/passkeys/register/verify', {
      method: 'POST',
      body: JSON.stringify({response, name}),
    }),
  passkeyLoginOptions: (identifier = '') =>
    request<{options: Record<string, unknown>}>('/auth/passkeys/login/options', {
      method: 'POST',
      body: JSON.stringify({identifier}),
    }),
  passkeyLoginVerify: (response: unknown, challenge: string) =>
    request<{user: User}>('/auth/passkeys/login/verify', {
      method: 'POST',
      body: JSON.stringify({response, challenge}),
    }),

  // Live Watchers & Rate History
  listWatchers: () => request<{watchers: WatcherItem[]}>('/watchers'),
  createWatcher: (payload: Record<string, unknown>) =>
    request<{watcher: WatcherItem}>('/watchers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWatcher: (id: number, payload: Record<string, unknown>) =>
    request<{watcher: WatcherItem}>(`/watchers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteWatcher: (id: number) =>
    request<{ok: boolean}>(`/watchers/${id}`, {method: 'DELETE'}),
  pollWatcherNow: (id: number) =>
    request<{ok: boolean; detail: string; reviewQueued?: boolean}>(`/watchers/${id}/poll`, {
      method: 'POST',
    }),
  listWatcherHistory: (id: number) =>
    request<{history: WatcherHistoryItem[]}>(`/watchers/${id}/history`),
  addWatcherHistory: (id: number, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/watchers/${id}/history`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteWatcherHistory: (id: number, histId: number) =>
    request<{ok: boolean}>(`/watchers/${id}/history/${histId}`, {method: 'DELETE'}),
  ocrUploadPoster: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{
      imageUrl: string;
      rawText: string;
      ocrError: string;
      suggestedValue: number | null;
      suggestedPeriod: string;
    }>('/watchers/ocr-upload', {method: 'POST', body: fd});
  },
  listWatcherReviews: () => request<{reviews: WatcherReviewItem[]}>('/watcher-reviews'),
  approveWatcherReview: (id: number, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/watcher-reviews/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dismissWatcherReview: (id: number) =>
    request<{ok: boolean}>(`/watcher-reviews/${id}/dismiss`, {method: 'POST'}),
  listWatcherRequests: () => request<{requests: WatcherRequestItem[]}>('/watcher-requests'),
  updateWatcherRequest: (id: number, status: 'pending' | 'added' | 'dismissed') =>
    request<{ok: boolean}>(`/watcher-requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({status}),
    }),
  deleteWatcherRequest: (id: number) =>
    request<{ok: boolean}>(`/watcher-requests/${id}`, {method: 'DELETE'}),
};
