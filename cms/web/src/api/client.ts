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

export interface SiteBranding {
  title: string;
  tagline: string;
  navbarTitle: string;
  logoUrl: string;
  footerCopyright: string;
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
  author_email?: string;
  body: string;
  status: 'approved' | 'pending' | 'spam';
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
  topSearches: {query: string; count: number}[];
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
  setupStatus: () => request<{hasUsers: boolean; userCount: number}>('/auth/setup-status'),
  register: (payload: {username: string; email: string; password: string}) =>
    request<{user: User; message: string}>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: {identifier: string; password: string}) =>
    request<{user: User}>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ok: boolean}>('/auth/logout', {method: 'POST'}),
  me: () => request<{user: User; permissions: PermissionRow[]}>('/auth/me'),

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

  // Docusaurus live rebuild
  docusaurusStatus: () =>
    request<{
      building: boolean;
      queued: boolean;
      lastStartedAt: string | null;
      lastSuccessAt: string | null;
      lastError: string | null;
    }>('/docusaurus/status'),
  rebuildDocusaurus: () =>
    request<{building: boolean}>('/docusaurus/rebuild', {method: 'POST'}),
};
