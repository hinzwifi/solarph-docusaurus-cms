import React, {useEffect, useState} from 'react';
import {
  CalendarClock,
  Check,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  api,
  type AnalyticsSummary,
  type CommentItem,
  type ContentType,
  type Post,
  type ScheduleItem,
  type User,
} from '../api/client';

interface Props {
  user: User;
  section: 'schedules' | 'analytics' | 'comments' | 'settings';
  contentTypes: ContentType[];
  onContentTypesChanged: () => void;
}

export default function OperationsPage({
  user,
  section,
  contentTypes,
  onContentTypesChanged,
}: Props) {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [storageInfo, setStorageInfo] = useState<{
    active: string;
    configured: Record<string, boolean>;
  } | null>(null);

  // New schedule form
  const [schedPostId, setSchedPostId] = useState<number>(0);
  const [schedAction, setSchedAction] = useState<'publish' | 'unpublish'>('publish');
  const [schedType, setSchedType] = useState<'once' | 'recurring'>('once');
  const [schedRunAt, setSchedRunAt] = useState('');
  const [schedCron, setSchedCron] = useState('0 9 * * 1');

  // New content type form
  const [ctName, setCtName] = useState('');
  const [ctSlug, setCtSlug] = useState('');
  const [ctDir, setCtDir] = useState('');
  const [ctView, setCtView] = useState<'table' | 'grid' | 'kanban'>('table');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      if (section === 'schedules') {
        const [sRes, pRes] = await Promise.all([api.listSchedules(), api.listPosts()]);
        setSchedules(sRes.schedules);
        setPosts(pRes.posts);
        if (pRes.posts[0] && !schedPostId) setSchedPostId(pRes.posts[0].id);
      } else if (section === 'analytics') {
        setAnalytics(await api.analyticsSummary());
      } else if (section === 'comments') {
        const res = await api.listComments();
        setComments(res.comments);
      } else {
        const res = await api.getSettings();
        setStorageInfo(res.storage);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load section.');
    }
  }

  useEffect(() => {
    void load();
  }, [section]);

  async function handleCreateSchedule(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.createSchedule({
        post_id: schedPostId,
        action: schedAction,
        schedule_type: schedType,
        run_at: schedType === 'once' ? new Date(schedRunAt).toISOString() : null,
        cron_expr: schedType === 'recurring' ? schedCron : null,
      });
      setMessage('Schedule created.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create schedule.');
    }
  }

  async function handleCreateContentType(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.createContentType({
        name: ctName,
        slug: ctSlug,
        directory: ctDir,
        default_view: ctView,
      });
      setCtName('');
      setCtSlug('');
      setCtDir('');
      setMessage('Content type added.');
      onContentTypesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create content type.');
    }
  }

  if (section === 'schedules') {
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {message && <div className="alertSuccess">{message}</div>}

        {user.role !== 'contributor' && (
          <form className="panel stack" onSubmit={(e) => void handleCreateSchedule(e)}>
            <div className="rowBetween">
              <strong>Schedule Content Update</strong>
              <button
                type="button"
                className="btn btnSm"
                onClick={async () => {
                  const res = await api.runSchedulesNow();
                  setMessage(`Scheduler tick complete (${res.executed} executed).`);
                  await load();
                }}
              >
                <Play size={14} /> Run Due Jobs Now
              </button>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.75rem',
              }}
            >
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="sc-post">Post</label>
                <select
                  id="sc-post"
                  className="select"
                  value={schedPostId}
                  onChange={(e) => setSchedPostId(Number(e.target.value))}
                >
                  {posts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="sc-act">Action</label>
                <select
                  id="sc-act"
                  className="select"
                  value={schedAction}
                  onChange={(e) => setSchedAction(e.target.value as 'publish' | 'unpublish')}
                >
                  <option value="publish">Publish to Docusaurus</option>
                  <option value="unpublish">Unpublish</option>
                </select>
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="sc-type">Frequency</label>
                <select
                  id="sc-type"
                  className="select"
                  value={schedType}
                  onChange={(e) => setSchedType(e.target.value as 'once' | 'recurring')}
                >
                  <option value="once">One-off Date/Time</option>
                  <option value="recurring">Recurring (5-field Cron)</option>
                </select>
              </div>
              {schedType === 'once' ? (
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="sc-date">Run At</label>
                  <input
                    id="sc-date"
                    type="datetime-local"
                    className="input"
                    required
                    value={schedRunAt}
                    onChange={(e) => setSchedRunAt(e.target.value)}
                  />
                </div>
              ) : (
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="sc-cron">Cron Expression</label>
                  <input
                    id="sc-cron"
                    className="input"
                    required
                    value={schedCron}
                    onChange={(e) => setSchedCron(e.target.value)}
                    placeholder="0 9 * * 1"
                  />
                </div>
              )}
              <div style={{display: 'flex', alignItems: 'flex-end'}}>
                <button type="submit" className="btn btnPrimary" style={{width: '100%'}}>
                  <CalendarClock size={15} /> Create Schedule
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Post</th>
                <th>Action</th>
                <th>Type</th>
                <th>Next Run</th>
                <th>Status</th>
                <th>Controls</th>
              </tr>
            </thead>
            <tbody>
              {schedules.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{textAlign: 'center', color: 'var(--text-muted)'}}>
                    No scheduled jobs yet.
                  </td>
                </tr>
              ) : (
                schedules.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.post_title}</strong></td>
                    <td>{s.action}</td>
                    <td>{s.schedule_type === 'recurring' ? `Cron: ${s.cron_expr}` : 'One-off'}</td>
                    <td className="num">{s.next_run_at ? new Date(s.next_run_at).toLocaleString() : '—'}</td>
                    <td>
                      <span className={`badge ${s.status === 'active' ? 'badgeScheduled' : 'badgeDraft'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td>
                      {user.role !== 'contributor' && (
                        <div className="toolbar">
                          {s.status !== 'completed' && (
                            <button
                              type="button"
                              className="btn btnSm"
                              onClick={async () => {
                                await api.toggleSchedule(
                                  s.id,
                                  s.status === 'active' ? 'paused' : 'active',
                                );
                                await load();
                              }}
                            >
                              {s.status === 'active' ? <Pause size={13} /> : <Play size={13} />}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btnDanger btnSm"
                            onClick={async () => {
                              await api.deleteSchedule(s.id);
                              await load();
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'analytics') {
    const maxViews = Math.max(1, ...(analytics?.dailyViews.map((d) => d.count) || [1]));
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {analytics && (
          <>
            <div className="statsStrip">
              <div className="statBox">
                <div className="statLabel">Total Posts</div>
                <div className="statValue">{analytics.totals.posts}</div>
              </div>
              <div className="statBox">
                <div className="statLabel">Published</div>
                <div className="statValue">{analytics.totals.published}</div>
              </div>
              <div className="statBox">
                <div className="statLabel">Pending Approvals</div>
                <div className="statValue">{analytics.totals.pendingApprovals}</div>
              </div>
              <div className="statBox">
                <div className="statLabel">Page Views</div>
                <div className="statValue">{analytics.totals.pageViews}</div>
              </div>
              <div className="statBox">
                <div className="statLabel">Searches</div>
                <div className="statValue">{analytics.totals.searches}</div>
              </div>
              <div className="statBox">
                <div className="statLabel">Comments</div>
                <div className="statValue">{analytics.totals.comments}</div>
              </div>
            </div>

            <div className="panel stack">
              <strong>Daily Page Views (Last 14 Days)</strong>
              {analytics.dailyViews.length === 0 ? (
                <p style={{margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem'}}>
                  No page views recorded yet.
                </p>
              ) : (
                <div style={{display: 'flex', alignItems: 'flex-end', gap: '0.5rem', height: '140px', paddingTop: '1rem'}}>
                  {analytics.dailyViews.map((d) => (
                    <div
                      key={d.day}
                      style={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.3rem',
                        height: '100%',
                        justifyContent: 'flex-end',
                      }}
                    >
                      <span className="num" style={{fontSize: '0.72rem', color: 'var(--text-muted)'}}>
                        {d.count}
                      </span>
                      <div
                        style={{
                          width: '100%',
                          maxWidth: '36px',
                          height: `${Math.max(8, Math.round((d.count / maxViews) * 95))}px`,
                          background: 'var(--accent)',
                          borderRadius: '4px 4px 0 0',
                        }}
                      />
                      <span style={{fontSize: '0.7rem', color: 'var(--text-muted)'}}>
                        {d.day.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '1rem',
              }}
            >
              <div className="panel stack">
                <strong>Top Viewed Paths</strong>
                {analytics.topPaths.length === 0 ? (
                  <span style={{color: 'var(--text-muted)', fontSize: '0.85rem'}}>No views yet.</span>
                ) : (
                  analytics.topPaths.map((p) => (
                    <div key={p.path} className="rowBetween" style={{fontSize: '0.86rem'}}>
                      <span>{p.path}</span>
                      <strong className="num">{p.views}</strong>
                    </div>
                  ))
                )}
              </div>
              <div className="panel stack">
                <strong>Top Search Queries</strong>
                {analytics.topSearches.length === 0 ? (
                  <span style={{color: 'var(--text-muted)', fontSize: '0.85rem'}}>No searches yet.</span>
                ) : (
                  analytics.topSearches.map((q) => (
                    <div key={q.query} className="rowBetween" style={{fontSize: '0.86rem'}}>
                      <span>{q.query}</span>
                      <strong className="num">{q.count}</strong>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (section === 'comments') {
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Post</th>
                <th>Author</th>
                <th>Comment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {comments.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{textAlign: 'center', color: 'var(--text-muted)'}}>
                    No comments posted yet. Readers can comment on any post with comments enabled.
                  </td>
                </tr>
              ) : (
                comments.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.post_title || `#${c.post_id}`}</strong></td>
                    <td>{c.author_name}</td>
                    <td>{c.body}</td>
                    <td>
                      <span className={`badge ${c.status === 'approved' ? 'badgePublished' : 'badgeRejected'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      {user.role !== 'contributor' && (
                        <div className="toolbar">
                          {c.status !== 'approved' && (
                            <button
                              type="button"
                              className="btn btnSm"
                              onClick={async () => {
                                await api.updateCommentStatus(c.id, 'approved');
                                await load();
                              }}
                            >
                              <Check size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btnDanger btnSm"
                            onClick={async () => {
                              await api.deleteComment(c.id);
                              await load();
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      {error && <div className="alertError">{error}</div>}
      {message && <div className="alertSuccess">{message}</div>}

      <div className="panel stack">
        <strong>Storage Connectors</strong>
        <div className="statsStrip">
          <div className="statBox">
            <div className="statLabel">Local Self-Hosted</div>
            <div className="statValue" style={{fontSize: '1.05rem'}}>Ready</div>
          </div>
          <div className="statBox">
            <div className="statLabel">AWS S3</div>
            <div className="statValue" style={{fontSize: '1.05rem'}}>
              {storageInfo?.configured.s3 ? 'Connected' : 'Configure in .env'}
            </div>
          </div>
          <div className="statBox">
            <div className="statLabel">Cloudflare R2</div>
            <div className="statValue" style={{fontSize: '1.05rem'}}>
              {storageInfo?.configured.r2 ? 'Connected' : 'Configure in .env'}
            </div>
          </div>
        </div>
      </div>

      {user.role !== 'contributor' && (
        <form className="panel stack" onSubmit={(e) => void handleCreateContentType(e)}>
          <strong>Add Custom Content Type</strong>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-name">Name</label>
              <input
                id="ct-name"
                className="input"
                required
                value={ctName}
                onChange={(e) => {
                  setCtName(e.target.value);
                  setCtSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, ''),
                  );
                }}
                placeholder="Case Studies"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-slug">Slug</label>
              <input
                id="ct-slug"
                className="input"
                required
                value={ctSlug}
                onChange={(e) => setCtSlug(e.target.value)}
                placeholder="case-studies"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-dir">Docusaurus Folder</label>
              <input
                id="ct-dir"
                className="input"
                value={ctDir}
                onChange={(e) => setCtDir(e.target.value)}
                placeholder="06-case-studies"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-view">Default View</label>
              <select
                id="ct-view"
                className="select"
                value={ctView}
                onChange={(e) => setCtView(e.target.value as 'table' | 'grid' | 'kanban')}
              >
                <option value="table">Table</option>
                <option value="grid">Grid</option>
                <option value="kanban">Kanban</option>
              </select>
            </div>
            <div style={{display: 'flex', alignItems: 'flex-end'}}>
              <button type="submit" className="btn btnPrimary" style={{width: '100%'}}>
                <Plus size={15} /> Create Type
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th>Content Type</th>
              <th>Slug</th>
              <th>Docs Directory</th>
              <th>Default View</th>
              <th>Posts</th>
            </tr>
          </thead>
          <tbody>
            {contentTypes.map((ct) => (
              <tr key={ct.id}>
                <td><strong>{ct.name}</strong></td>
                <td>{ct.slug}</td>
                <td><code>docs/{ct.directory || '.'}</code></td>
                <td>{ct.default_view}</td>
                <td className="num">{ct.post_count ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
