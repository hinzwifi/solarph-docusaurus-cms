import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Ban,
  Bell,
  CalendarClock,
  Check,
  DatabaseBackup,
  Download,
  Edit3,
  Globe,
  GripVertical,
  Heart,
  MessageSquare,
  Pause,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Save,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import SettingsToolsPanel from './SettingsToolsPanel';
import ServerIntegrationsPanel from './ServerIntegrationsPanel';
import SnippetsGlossaryPanel from '../components/SnippetsGlossaryPanel';
import {evaluateBrandContrast} from '../utils/contrast';
import {
  api,
  type AnalyticsSummary,
  type AppriseSettings,
  type AuditLogItem,
  type BackupItem,
  type CommentItem,
  type ContentType,
  type Post,
  type ScheduleItem,
  type SiteBranding,
  type SystemHealth,
  type User,
} from '../api/client';

interface Props {
  user: User;
  section: 'schedules' | 'analytics' | 'audit' | 'comments' | 'settings';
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
  const [sysHealth, setSysHealth] = useState<SystemHealth | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [dragCtIdx, setDragCtIdx] = useState<number | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [selectedCommentPostId, setSelectedCommentPostId] = useState<number | 'all'>('all');
  const [mutedSeeds, setMutedSeeds] = useState<{seed: string; reason: string; created_at: string}[]>([]);
  const [spamKeywords, setSpamKeywords] = useState('');
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(false);
  const [autoBackupS3, setAutoBackupS3] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [robotsTxt, setRobotsTxt] = useState('');
  const [buildMinify, setBuildMinify] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [settingsTab, setSettingsTab] = useState<
    'branding' | 'types' | 'storage' | 'security' | 'integrations'
  >(user.role === 'admin' ? 'branding' : 'security');
  const [storageInfo, setStorageInfo] = useState<{
    active: string;
    configured: Record<string, boolean>;
  } | null>(null);
  const [branding, setBranding] = useState<SiteBranding>({
    title: 'Docs Hub',
    tagline: '',
    navbarTitle: 'Docs Hub',
    logoUrl: 'img/logo.svg',
    footerCopyright: '',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoDragging, setLogoDragging] = useState(false);
  const [apprise, setApprise] = useState<AppriseSettings>({
    enabled: false,
    apiUrl: 'http://apprise:8000/notify',
    urls: '',
    notifyOnSubmission: true,
    notifyOnReview: true,
    notifyOnComment: true,
  });

  // New schedule form
  const [schedPostId, setSchedPostId] = useState<number>(0);
  const [schedAction, setSchedAction] = useState<'publish' | 'unpublish'>('publish');
  const [schedType, setSchedType] = useState<'once' | 'recurring'>('once');
  const [schedRunAt, setSchedRunAt] = useState('');
  const [schedCron, setSchedCron] = useState('0 9 * * 1');

  // Content type CRUD form (Create + Edit)
  const [editingCtId, setEditingCtId] = useState<number | null>(null);
  const [ctName, setCtName] = useState('');
  const [ctSlug, setCtSlug] = useState('');
  const [ctDir, setCtDir] = useState('');
  const [ctDesc, setCtDesc] = useState('');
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
        const [aRes, hRes] = await Promise.all([
          api.analyticsSummary(),
          api.systemHealth().catch(() => null),
        ]);
        setAnalytics(aRes);
        if (hRes) setSysHealth(hRes);
      } else if (section === 'audit') {
        const res = await api.listAuditLogs(auditSearch);
        setAuditLogs(res.logs);
      } else if (section === 'comments') {
        const [cRes, pRes, mRes, setRes] = await Promise.all([
          api.listComments(),
          api.listPosts(),
          api.listMutedSeeds().catch(() => ({muted: []})),
          api.getSettings().catch(() => ({
            settings: {} as Record<string, unknown>,
            apprise: null,
            storage: {active: 'local', configured: {}},
          })),
        ]);
        setComments(cRes.comments);
        setPosts(pRes.posts);
        setMutedSeeds(mRes.muted);
        if (typeof setRes.settings.comment_spam_keywords === 'string') {
          setSpamKeywords(setRes.settings.comment_spam_keywords);
        }
      } else {
        const [res, seoRes] = await Promise.all([
          api.getSettings(),
          api.getSeoSettings().catch(() => null),
        ]);
        setStorageInfo(res.storage);
        if (seoRes) {
          setRobotsTxt(seoRes.robotsTxt);
          setBuildMinify(seoRes.buildMinify);
        }
        setAutoBackupEnabled(
          res.settings.auto_backup_enabled === true ||
            res.settings.auto_backup_enabled === 'true',
        );
        setAutoBackupS3(
          res.settings.auto_backup_s3 === true ||
            res.settings.auto_backup_s3 === 'true',
        );
        setRegistrationEnabled(
          res.settings.registration_enabled !== false &&
            res.settings.registration_enabled !== 'false',
        );
        if (res.settings.branding && typeof res.settings.branding === 'object') {
          setBranding((prev) => ({
            ...prev,
            ...(res.settings.branding as Partial<SiteBranding>),
          }));
        }
        if (res.apprise) {
          setApprise(res.apprise);
        }
        if (user.role === 'admin') {
          const bRes = await api.listBackups().catch(() => ({backups: []}));
          setBackups(bRes.backups);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load section.');
    }
  }

  useEffect(() => {
    void load();
  }, [section, auditSearch]);

  async function moveContentTypeOrder(fromIdx: number, toIdx: number) {
    if (toIdx < 0 || toIdx >= contentTypes.length || fromIdx === toIdx) return;
    const next = [...contentTypes];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setError('');
    try {
      await api.reorderContentTypes(next.map((ct) => ct.id));
      setMessage('Sidebar category order updated & Docusaurus rebuild triggered.');
      onContentTypesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed.');
    }
  }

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

  function startEditContentType(ct: ContentType) {
    setEditingCtId(ct.id);
    setCtName(ct.name);
    setCtSlug(ct.slug);
    setCtDir(ct.directory);
    setCtDesc(ct.description || '');
    setCtView(ct.default_view);
  }

  function resetContentTypeForm() {
    setEditingCtId(null);
    setCtName('');
    setCtSlug('');
    setCtDir('');
    setCtDesc('');
    setCtView('table');
  }

  async function handleSaveContentType(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const payload = {
        name: ctName.trim(),
        slug: ctSlug.trim(),
        directory: ctDir.trim(),
        description: ctDesc.trim(),
        default_view: ctView,
      };
      if (editingCtId) {
        await api.updateContentType(editingCtId, payload);
        setMessage('Content type updated and _category_.json synced to Docusaurus.');
      } else {
        await api.createContentType(payload);
        setMessage('Content type created and _category_.json synced to Docusaurus.');
      }
      resetContentTypeForm();
      onContentTypesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save content type.');
    }
  }

  async function handleDeleteContentType(id: number, name: string) {
    if (!window.confirm(`Delete content type "${name}" and its posts?`)) return;
    setError('');
    setMessage('');
    try {
      await api.deleteContentType(id);
      if (editingCtId === id) resetContentTypeForm();
      setMessage(`Deleted content type "${name}".`);
      onContentTypesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete content type.');
    }
  }

  const commentsByPost = useMemo(() => {
    const map = new Map<
      number,
      {post: Post | null; postId: number; title: string; slug: string; commentsEnabled: boolean; items: CommentItem[]}
    >();

    for (const p of posts) {
      map.set(p.id, {
        post: p,
        postId: p.id,
        title: p.title,
        slug: p.slug,
        commentsEnabled: Boolean(p.comments_enabled),
        items: [],
      });
    }

    for (const c of comments) {
      if (!map.has(c.post_id)) {
        map.set(c.post_id, {
          post: null,
          postId: c.post_id,
          title: c.post_title || `Post #${c.post_id}`,
          slug: c.post_slug || '',
          commentsEnabled: Boolean(c.comments_enabled ?? 1),
          items: [],
        });
      }
      map.get(c.post_id)!.items.push(c);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title),
    );
  }, [posts, comments]);

  if (section === 'schedules') {
    const [calYear, calMon] = calendarMonth.split('-').map(Number);
    const daysInMonth = new Date(calYear, calMon, 0).getDate();
    const firstWeekday = new Date(calYear, calMon - 1, 1).getDay();
    const eventsByDay = new Map<number, ScheduleItem[]>();
    for (const s of schedules) {
      const targetIso = s.next_run_at || s.run_at || '';
      if (targetIso.startsWith(calendarMonth)) {
        const dayNum = Number(targetIso.slice(8, 10));
        if (dayNum >= 1 && dayNum <= 31) {
          eventsByDay.set(dayNum, [...(eventsByDay.get(dayNum) || []), s]);
        }
      }
    }
    const shiftCalendarMonth = (delta: number) => {
      const d = new Date(calYear, calMon - 1 + delta, 1);
      setCalendarMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    };

    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {message && <div className="alertSuccess">{message}</div>}

        {/* Feature #1: Visual Content Calendar */}
        <div className="panel stack" style={{gap: '0.65rem'}}>
          <div className="rowBetween">
            <div className="toolbar">
              <CalendarClock size={16} />
              <strong>Content Calendar — {calendarMonth}</strong>
            </div>
            <div className="toolbar">
              <button type="button" className="btn btnSm" onClick={() => shiftCalendarMonth(-1)}>
                Prev
              </button>
              <button
                type="button"
                className="btn btnSm"
                onClick={() => setCalendarMonth(new Date().toISOString().slice(0, 7))}
              >
                Today
              </button>
              <button type="button" className="btn btnSm" onClick={() => shiftCalendarMonth(1)}>
                Next
              </button>
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: '0.35rem',
            }}
          >
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dow) => (
              <div
                key={dow}
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textAlign: 'center',
                  paddingBottom: '0.2rem',
                }}
              >
                {dow}
              </div>
            ))}
            {Array.from({length: firstWeekday}).map((_, idx) => (
              <div key={`pad-${idx}`} />
            ))}
            {Array.from({length: daysInMonth}).map((_, idx) => {
              const dayNum = idx + 1;
              const dayEvents = eventsByDay.get(dayNum) || [];
              return (
                <div
                  key={dayNum}
                  style={{
                    minHeight: 62,
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '0.3rem',
                    background: dayEvents.length > 0 ? 'var(--bg-muted)' : 'transparent',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.2rem',
                  }}
                >
                  <span className="num" style={{fontSize: '0.72rem', fontWeight: 700}}>
                    {dayNum}
                  </span>
                  {dayEvents.slice(0, 2).map((ev) => (
                    <span
                      key={ev.id}
                      title={`${ev.action.toUpperCase()}: ${ev.post_title || ev.post_id}`}
                      style={{
                        fontSize: '0.66rem',
                        padding: '0.1rem 0.28rem',
                        borderRadius: 4,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        background:
                          ev.action === 'publish'
                            ? 'rgba(22, 163, 74, 0.16)'
                            : 'rgba(217, 119, 6, 0.18)',
                        color: ev.action === 'publish' ? '#15803d' : '#b45309',
                        fontWeight: 600,
                      }}
                    >
                      {ev.action === 'publish' ? 'Pub' : 'Unpub'}: {ev.post_title || `#${ev.post_id}`}
                    </span>
                  ))}
                  {dayEvents.length > 2 && (
                    <span style={{fontSize: '0.65rem', color: 'var(--text-muted)'}}>
                      +{dayEvents.length - 2} more
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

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

  if (section === 'audit') {
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        <div className="panel rowBetween">
          <div className="toolbar">
            <Activity size={16} />
            <strong>Activity &amp; Audit Log</strong>
          </div>
          <input
            className="input"
            style={{maxWidth: '280px'}}
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder="Filter by user, action, or details..."
          />
        </div>
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{textAlign: 'center', color: 'var(--text-muted)'}}>
                    No audit activity recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="num" style={{fontSize: '0.8rem', whiteSpace: 'nowrap', color: 'var(--text-muted)'}}>
                      {log.created_at.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td>
                      <strong>{log.actor_username}</strong>{' '}
                      <span className="badge badgeDraft">{log.actor_role}</span>
                    </td>
                    <td><code>{log.action}</code></td>
                    <td style={{fontSize: '0.85rem'}}>{log.details}</td>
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
    const fbYes = analytics?.feedback?.helpfulCount || 0;
    const fbNo = analytics?.feedback?.notHelpfulCount || 0;
    const fbTotal = fbYes + fbNo;
    const helpfulPct = fbTotal > 0 ? Math.round((fbYes / fbTotal) * 100) : null;
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {/* #15 System & Performance Telemetry Card */}
        {sysHealth && (
          <div className="panel stack" style={{gap: '0.6rem'}}>
            <div className="rowBetween">
              <div className="toolbar">
                <Activity size={16} />
                <strong>System &amp; Performance Telemetry</strong>
                <span className={`badge ${sysHealth.status === 'ok' ? 'badgePublished' : 'badgeRejected'}`}>
                  {sysHealth.status.toUpperCase()}
                </span>
              </div>
              <button
                type="button"
                className="btn btnSm"
                onClick={async () => {
                  const h = await api.systemHealth().catch(() => null);
                  if (h) setSysHealth(h);
                }}
              >
                Refresh
              </button>
            </div>
            <div className="statsStrip">
              <div className="statBox">
                <div className="statLabel">Active Build Slot</div>
                <div className="statValue" style={{fontSize: '1.05rem'}}>
                  <code>{sysHealth.activeBuildSlot || 'build'}</code>
                </div>
              </div>
              <div className="statBox">
                <div className="statLabel">RAM Usage (RSS)</div>
                <div className="statValue num">{sysHealth.memoryRssMb} MB</div>
              </div>
              <div className="statBox">
                <div className="statLabel">Free Disk</div>
                <div className="statValue num">
                  {sysHealth.freeDiskMb !== null ? `${(sysHealth.freeDiskMb / 1024).toFixed(1)} GB` : '—'}
                </div>
              </div>
              <div className="statBox">
                <div className="statLabel">SQLite DB Size</div>
                <div className="statValue num">{sysHealth.dbSizeKb ?? 0} KB</div>
              </div>
              <div className="statBox">
                <div className="statLabel">RAM Cache</div>
                <div className="statValue num">
                  {(sysHealth.htmlCacheEntries ?? 0) + (sysHealth.apiCacheEntries ?? 0)} items
                </div>
              </div>
              <div className="statBox">
                <div className="statLabel">Uptime</div>
                <div className="statValue num">
                  {sysHealth.uptimeSeconds >= 3600
                    ? `${(sysHealth.uptimeSeconds / 3600).toFixed(1)}h`
                    : `${Math.max(1, Math.round(sysHealth.uptimeSeconds / 60))}m`}
                </div>
              </div>
            </div>
          </div>
        )}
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
              <div className="statBox">
                <div className="statLabel">Helpful Score</div>
                <div className="statValue">
                  {helpfulPct !== null ? `${helpfulPct}%` : '—'}
                </div>
              </div>
            </div>

            <div className="panel stack">
              <strong>Daily Page Views (Last 30 Days · Privacy-First / Zero Cookies)</strong>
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
              <div className="panel stack">
                <strong>Top External Referrers</strong>
                {!analytics.topReferrers || analytics.topReferrers.length === 0 ? (
                  <span style={{color: 'var(--text-muted)', fontSize: '0.85rem'}}>
                    No external referrers recorded yet.
                  </span>
                ) : (
                  analytics.topReferrers.map((r) => (
                    <div key={r.referrer} className="rowBetween" style={{fontSize: '0.86rem'}}>
                      <span>{r.referrer}</span>
                      <strong className="num">{r.views}</strong>
                    </div>
                  ))
                )}
              </div>
              <div className="panel stack">
                <strong>Zero-Result Searches (Missing Guides)</strong>
                <span style={{color: 'var(--text-muted)', fontSize: '0.76rem'}}>
                  Topics readers searched for that returned 0 results — great ideas for new guides.
                </span>
                {!analytics.zeroResultSearches || analytics.zeroResultSearches.length === 0 ? (
                  <span style={{color: 'var(--text-muted)', fontSize: '0.85rem'}}>
                    All reader searches matched existing guides!
                  </span>
                ) : (
                  analytics.zeroResultSearches.map((z) => (
                    <div key={z.query} className="rowBetween" style={{fontSize: '0.86rem'}}>
                      <span>
                        <code>{z.query}</code>
                      </span>
                      <span className="badge badgePending num">{z.count}x</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="panel stack">
              <div className="rowBetween">
                <div className="toolbar">
                  <ThumbsUp size={15} />
                  <strong>Reader Feedback Notes ({fbYes} helpful · {fbNo} needs work)</strong>
                </div>
              </div>
              {!analytics.feedback?.recentNotes?.length ? (
                <span style={{color: 'var(--text-muted)', fontSize: '0.85rem'}}>
                  No written reader feedback notes yet.
                </span>
              ) : (
                analytics.feedback.recentNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rowBetween"
                    style={{
                      fontSize: '0.85rem',
                      padding: '0.5rem 0.65rem',
                      borderRadius: '6px',
                      background: 'var(--surface-subtle)',
                    }}
                  >
                    <div>
                      <strong>{n.post_title}</strong>: {n.note}
                    </div>
                    <span className={`badge ${n.helpful ? 'badgePublished' : 'badgeRejected'}`}>
                      {n.helpful ? 'Helpful' : 'Needs work'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  if (section === 'comments') {
    const visibleGroups =
      selectedCommentPostId === 'all'
        ? commentsByPost.filter((g) => g.items.length > 0)
        : commentsByPost.filter((g) => g.postId === selectedCommentPostId);

    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {message && <div className="alertSuccess">{message}</div>}

        <div className="panel rowBetween">
          <div className="toolbar">
            <MessageSquare size={16} />
            <strong>Filter by Post:</strong>
            <select
              className="select"
              style={{width: 'auto', minWidth: '240px'}}
              value={selectedCommentPostId}
              onChange={(e) =>
                setSelectedCommentPostId(
                  e.target.value === 'all' ? 'all' : Number(e.target.value),
                )
              }
            >
              <option value="all">
                All Posts with Comments ({comments.length} total)
              </option>
              {commentsByPost.map((g) => (
                <option key={g.postId} value={g.postId}>
                  {g.title} ({g.items.length})
                </option>
              ))}
            </select>
          </div>
          <span style={{fontSize: '0.84rem', color: 'var(--text-muted)'}}>
            Toggle comments on/off per post directly below
          </span>
        </div>

        {visibleGroups.length === 0 ? (
          <div className="panel" style={{textAlign: 'center', color: 'var(--text-muted)'}}>
            No comments on the selected post(s) yet.
          </div>
        ) : (
          visibleGroups.map((group) => (
            <div key={group.postId} className="panel stack">
              <div className="rowBetween">
                <div>
                  <strong>{group.title}</strong>
                  <div style={{fontSize: '0.78rem', color: 'var(--text-muted)'}}>
                    /{group.slug} • {group.items.length} comment{group.items.length === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="toolbar">
                  <button
                    type="button"
                    className={`btn btnSm ${group.commentsEnabled ? 'btnPrimary' : ''}`}
                    onClick={async () => {
                      await api.updatePost(group.postId, {
                        comments_enabled: !group.commentsEnabled,
                      });
                      setMessage(
                        `Comments ${!group.commentsEnabled ? 'enabled' : 'disabled'} on "${group.title}".`,
                      );
                      await load();
                    }}
                  >
                    {group.commentsEnabled ? 'Comments On' : 'Comments Off'}
                  </button>
                </div>
              </div>

              {group.items.length === 0 ? (
                <p style={{margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)'}}>
                  No comments yet on this post.
                </p>
              ) : (
                <div className="stack" style={{gap: '0.55rem'}}>
                  {group.items.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        padding: '0.7rem 0.85rem',
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <div className="rowBetween" style={{marginBottom: '0.35rem'}}>
                        <div className="toolbar" style={{gap: '0.45rem'}}>
                          <strong style={{fontSize: '0.86rem'}}>{c.author_name}</strong>
                          {Boolean(c.is_staff) && (
                            <span className="badge badgePublished">Staff</span>
                          )}
                          {Boolean(c.is_pinned) && (
                            <span className="badge badgeScheduled">Pinned</span>
                          )}
                          {(c.report_count ?? 0) > 0 && (
                            <span className="badge badgeRejected">
                              Reported ({c.report_count})
                            </span>
                          )}
                          {c.parent_id && (
                            <span className="badge badgeDraft">Reply</span>
                          )}
                          <span
                            className={`badge ${
                              c.status === 'approved' ? 'badgePublished' : 'badgeRejected'
                            }`}
                          >
                            {c.status}
                          </span>
                          <span
                            className="num"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              fontSize: '0.78rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <Heart size={12} /> {c.like_count ?? 0}
                          </span>
                        </div>
                        <div className="toolbar">
                          <span style={{fontSize: '0.76rem', color: 'var(--text-muted)'}}>
                            {c.created_at.slice(0, 16).replace('T', ' ')}
                          </span>
                          {c.status !== 'approved' && (
                            <button
                              type="button"
                              className="btn btnSm"
                              title="Approve"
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
                            className={`btn btnSm ${c.is_pinned ? 'btnPrimary' : ''}`}
                            title={c.is_pinned ? 'Unpin Comment' : 'Pin Comment'}
                            onClick={async () => {
                              await api.togglePinComment(c.id);
                              await load();
                            }}
                          >
                            <Pin size={13} />
                          </button>
                          {c.avatar_seed && (
                            <button
                              type="button"
                              className="btn btnSm"
                              title={`Mute anonymous device (${c.avatar_seed})`}
                              onClick={async () => {
                                await api.muteSeed(c.avatar_seed!, `Muted from comment #${c.id}`);
                                setMessage(`Muted device seed ${c.avatar_seed}.`);
                                await load();
                              }}
                            >
                              <Ban size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btnDanger btnSm"
                            title="Delete Comment"
                            onClick={async () => {
                              await api.deleteComment(c.id);
                              await load();
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div style={{fontSize: '0.88rem', whiteSpace: 'pre-wrap'}}>{c.body}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        <div className="panel stack">
          <strong>Moderation Safety: Spam Keywords &amp; Muted Anonymous Devices</strong>
          {user.role === 'admin' && (
            <div className="toolbar">
              <input
                className="input"
                style={{flex: 1}}
                value={spamKeywords}
                onChange={(e) => setSpamKeywords(e.target.value)}
                placeholder="Comma-separated blocked words (e.g. casino, crypto-scam, telegram-spam)"
              />
              <button
                type="button"
                className="btn btnPrimary btnSm"
                onClick={async () => {
                  await api.saveSettings({comment_spam_keywords: spamKeywords});
                  setMessage('Spam keyword filter saved.');
                }}
              >
                <Save size={13} /> Save Filter
              </button>
            </div>
          )}
          {mutedSeeds.length === 0 ? (
            <span style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
              No muted anonymous device seeds.
            </span>
          ) : (
            <div className="stack" style={{gap: '0.35rem'}}>
              {mutedSeeds.map((m) => (
                <div
                  key={m.seed}
                  className="rowBetween"
                  style={{fontSize: '0.82rem', padding: '0.4rem 0.6rem', background: 'var(--surface-subtle)', borderRadius: '6px'}}
                >
                  <span>
                    <code>{m.seed}</code> — {m.reason || 'Muted'}
                  </span>
                  <button
                    type="button"
                    className="btn btnSm"
                    onClick={async () => {
                      await api.unmuteSeed(m.seed);
                      await load();
                    }}
                  >
                    Unmute
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const brandContrast = evaluateBrandContrast(branding.primaryColor || '#2e8555');

  return (
    <div className="stack">
      {error && <div className="alertError">{error}</div>}
      {message && <div className="alertSuccess">{message}</div>}

      {/* 5 Clean Settings Tabs */}
      <div className="panel toolbar" role="tablist" aria-label="Settings Categories" style={{gap: '0.45rem'}}>
        {user.role === 'admin' && (
          <button
            type="button"
            role="tab"
            aria-selected={settingsTab === 'branding'}
            className={`btn btnSm ${settingsTab === 'branding' ? 'btnPrimary' : ''}`}
            onClick={() => setSettingsTab('branding')}
          >
            Branding &amp; Theme
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'types'}
          className={`btn btnSm ${settingsTab === 'types' ? 'btnPrimary' : ''}`}
          onClick={() => setSettingsTab('types')}
        >
          Content Types
        </button>
        {user.role === 'admin' && (
          <button
            type="button"
            role="tab"
            aria-selected={settingsTab === 'storage'}
            className={`btn btnSm ${settingsTab === 'storage' ? 'btnPrimary' : ''}`}
            onClick={() => setSettingsTab('storage')}
          >
            Storage &amp; Backups
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={settingsTab === 'security'}
          className={`btn btnSm ${settingsTab === 'security' ? 'btnPrimary' : ''}`}
          onClick={() => setSettingsTab('security')}
        >
          Security &amp; API
        </button>
        {user.role !== 'contributor' && (
          <button
            type="button"
            role="tab"
            aria-selected={settingsTab === 'integrations'}
            className={`btn btnSm ${settingsTab === 'integrations' ? 'btnPrimary' : ''}`}
            onClick={() => setSettingsTab('integrations')}
          >
            Integrations
          </button>
        )}
      </div>

      {settingsTab === 'storage' && (
      <div className="panel stack">
        <strong>Storage Connectors</strong>
        <div className="statsStrip">
          <div className="statBox">
            <div className="statLabel">Local Self-Hosted</div>
            <div className="statValue" style={{fontSize: '1.05rem'}}>Ready</div>
          </div>
          <div className="statBox">
            <div className="statLabel">S3 / Self-Hosted S3 (MinIO, Garage)</div>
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
      )}

      {settingsTab === 'branding' && user.role === 'admin' && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            setMessage('');
            try {
              await api.saveSettings({branding});
              setMessage('Site branding saved & Docusaurus rebuild triggered.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to save branding.');
            }
          }}
        >
          <div className="rowBetween">
            <div className="toolbar">
              <Globe size={16} />
              <strong>Docusaurus Site Branding &amp; SEO</strong>
            </div>
            <button type="submit" className="btn btnPrimary btnSm">
              <Save size={14} /> Save Branding &amp; Rebuild
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-title">Site Title</label>
              <input
                id="br-title"
                className="input"
                value={branding.title}
                onChange={(e) => setBranding({...branding, title: e.target.value})}
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-nav">Navbar Title</label>
              <input
                id="br-nav"
                className="input"
                value={branding.navbarTitle}
                onChange={(e) => setBranding({...branding, navbarTitle: e.target.value})}
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-tag">Tagline / SEO Subtitle</label>
              <input
                id="br-tag"
                className="input"
                value={branding.tagline}
                onChange={(e) => setBranding({...branding, tagline: e.target.value})}
              />
            </div>
            <div className="fieldGroup" style={{gridColumn: '1 / -1'}}>
              <span className="fieldLabel">Site Logo (Drag &amp; Drop or Click to Upload)</span>
              <div
                className={`dropzone ${logoDragging ? 'dropzoneActive' : ''}`}
                style={{padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', textAlign: 'left', flexWrap: 'wrap'}}
                onDragOver={(e) => {
                  e.preventDefault();
                  setLogoDragging(true);
                }}
                onDragLeave={() => setLogoDragging(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setLogoDragging(false);
                  const files = Array.from(e.dataTransfer.files).filter((f) =>
                    f.type.startsWith('image/'),
                  );
                  if (files.length === 0) return;
                  setUploadingLogo(true);
                  setError('');
                  try {
                    const res = await api.uploadMedia([files[0]]);
                    if (res.media[0]) {
                      setBranding((prev) => ({...prev, logoUrl: res.media[0].url}));
                      setMessage('Logo uploaded! Click "Save Branding & Rebuild" to publish.');
                    }
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Logo upload failed.');
                  } finally {
                    setUploadingLogo(false);
                  }
                }}
                onClick={() => {
                  document.getElementById('br-logo-file')?.click();
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    document.getElementById('br-logo-file')?.click();
                  }
                }}
              >
                <div style={{display: 'flex', alignItems: 'center', gap: '0.85rem'}}>
                  <img
                    src={branding.logoUrl.startsWith('/') || branding.logoUrl.startsWith('http') ? branding.logoUrl : `/${branding.logoUrl}`}
                    alt="Current site logo"
                    style={{
                      width: '44px',
                      height: '44px',
                      objectFit: 'contain',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      padding: '4px',
                    }}
                  />
                  <div>
                    <div style={{fontWeight: 600, fontSize: '0.88rem'}}>
                      {uploadingLogo ? 'Uploading logo...' : 'Drop logo image here or click to browse'}
                    </div>
                    <div style={{fontSize: '0.78rem', color: 'var(--text-muted)'}}>
                      PNG, SVG, JPG, or WebP (auto-optimized)
                    </div>
                  </div>
                </div>
                <div className="toolbar" onClick={(e) => e.stopPropagation()}>
                  {branding.logoUrl !== 'img/logo.svg' && (
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={() => setBranding({...branding, logoUrl: 'img/logo.svg'})}
                    >
                      Reset Default
                    </button>
                  )}
                </div>
                <input
                  id="br-logo-file"
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingLogo(true);
                    setError('');
                    try {
                      const res = await api.uploadMedia([file]);
                      if (res.media[0]) {
                        setBranding((prev) => ({...prev, logoUrl: res.media[0].url}));
                        setMessage('Logo uploaded! Click "Save Branding & Rebuild" to publish.');
                      }
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Logo upload failed.');
                    } finally {
                      setUploadingLogo(false);
                    }
                  }}
                />
              </div>
            </div>
            <div className="fieldGroup" style={{gridColumn: '1 / -1'}}>
              <label className="fieldLabel" htmlFor="br-copy">Footer Copyright</label>
              <input
                id="br-copy"
                className="input"
                value={branding.footerCopyright}
                onChange={(e) => setBranding({...branding, footerCopyright: e.target.value})}
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-color">Primary Brand Color</label>
              <div className="toolbar">
                <input
                  id="br-color"
                  type="color"
                  value={branding.primaryColor || '#2e8555'}
                  onChange={(e) => setBranding({...branding, primaryColor: e.target.value})}
                  style={{width: '44px', height: '36px', border: '1px solid var(--border)', borderRadius: '6px', cursor: 'pointer'}}
                />
                <input
                  className="input"
                  value={branding.primaryColor || '#2e8555'}
                  onChange={(e) => setBranding({...branding, primaryColor: e.target.value})}
                  placeholder="#2e8555"
                />
              </div>
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-mode">Default Theme Mode</label>
              <select
                id="br-mode"
                className="select"
                value={branding.defaultColorMode || 'light'}
                onChange={(e) =>
                  setBranding({
                    ...branding,
                    defaultColorMode: e.target.value as 'light' | 'dark',
                  })
                }
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
            <div className="fieldGroup" style={{gridColumn: '1 / -1'}}>
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '0.85rem 1rem',
                  background: 'var(--surface-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                <div className="rowBetween" style={{flexWrap: 'wrap', gap: '0.5rem'}}>
                  <strong style={{fontSize: '0.86rem'}}>
                    WCAG Text Visibility &amp; Adaptive Contrast Check
                  </strong>
                  <div className="toolbar" style={{gap: '0.4rem'}}>
                    <span
                      className={`badge ${
                        brandContrast.heroGrade === 'Low Contrast'
                          ? 'badgeRejected'
                          : 'badgePublished'
                      }`}
                    >
                      Hero: {brandContrast.heroRatio}:1 ({brandContrast.heroGrade})
                    </span>
                    <span
                      className={`badge ${
                        brandContrast.lightSurfaceGrade === 'Low Contrast'
                          ? 'badgePending'
                          : 'badgePublished'
                      }`}
                    >
                      Light Mode: {brandContrast.lightSurfaceRatio}:1 ({brandContrast.lightSurfaceGrade})
                    </span>
                    <span
                      className={`badge ${
                        brandContrast.darkSurfaceGrade === 'Low Contrast'
                          ? 'badgePending'
                          : 'badgePublished'
                      }`}
                    >
                      Dark Mode: {brandContrast.darkSurfaceRatio}:1 ({brandContrast.darkSurfaceGrade})
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '0.6rem',
                  }}
                >
                  <div
                    style={{
                      background: branding.primaryColor || '#2e8555',
                      color: brandContrast.bestHeroInk,
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                    }}
                  >
                    Aa Hero Banner Preview (Auto{' '}
                    {brandContrast.bestHeroInk === '#ffffff' ? 'White' : 'Dark'} Ink)
                  </div>
                  <div
                    style={{
                      background: '#ffffff',
                      color: branding.primaryColor || '#2e8555',
                      border: '1px solid var(--border)',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                    }}
                  >
                    Aa Light Mode Link Preview
                  </div>
                  <div
                    style={{
                      background: '#0f172a',
                      color: brandContrast.darkModeAccent,
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                    }}
                  >
                    Aa Dark Mode Link Preview
                  </div>
                </div>
              </div>
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-locales">
                Enabled Languages / i18n (comma-separated, e.g. en, es, fil)
              </label>
              <input
                id="br-locales"
                className="input"
                value={(branding.locales || ['en']).join(', ')}
                onChange={(e) =>
                  setBranding({
                    ...branding,
                    locales: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="en, es, fil"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="br-analytics-src">
                Head Analytics Script URL (Plausible / Umami / Custom)
              </label>
              <input
                id="br-analytics-src"
                className="input"
                value={branding.analyticsScriptUrl || ''}
                onChange={(e) =>
                  setBranding({...branding, analyticsScriptUrl: e.target.value})
                }
                placeholder="https://analytics.yourdomain.com/js/script.js"
              />
            </div>
            <div className="fieldGroup" style={{gridColumn: '1 / -1'}}>
              <label className="fieldLabel" htmlFor="br-custom-css">
                Custom CSS Overrides (injected into src/css/custom.css)
              </label>
              <textarea
                id="br-custom-css"
                className="textarea"
                style={{fontFamily: 'var(--font-mono)', minHeight: '72px'}}
                value={branding.customCss || ''}
                onChange={(e) => setBranding({...branding, customCss: e.target.value})}
                placeholder="/* e.g. .hero__title { letter-spacing: -0.02em; } */"
              />
            </div>
          </div>
        </form>
      )}

      {settingsTab === 'integrations' && user.role === 'admin' && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            setMessage('');
            try {
              await api.saveSettings({apprise});
              setMessage('Apprise notification settings saved.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to save Apprise settings.');
            }
          }}
        >
          <div className="rowBetween">
            <div className="toolbar">
              <Bell size={16} />
              <strong>Apprise Notifications (100+ Services: Discord, Telegram, ntfy, Slack, Home Assistant)</strong>
            </div>
            <div className="toolbar">
              <button
                type="button"
                className="btn btnSm"
                onClick={async () => {
                  setError('');
                  setMessage('');
                  try {
                    await api.saveSettings({apprise});
                    const res = await api.testNotification();
                    setMessage(res.detail);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Test notification failed.');
                  }
                }}
              >
                <Send size={13} /> Send Test
              </button>
              <button type="submit" className="btn btnPrimary btnSm">
                <Save size={14} /> Save Apprise
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ap-url">Apprise API Endpoint</label>
              <input
                id="ap-url"
                className="input"
                value={apprise.apiUrl}
                onChange={(e) => setApprise({...apprise, apiUrl: e.target.value})}
                placeholder="http://apprise:8000/notify"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ap-urls">
                Apprise Notification URLs (comma-separated)
              </label>
              <input
                id="ap-urls"
                className="input"
                value={apprise.urls}
                onChange={(e) => setApprise({...apprise, urls: e.target.value})}
                placeholder="discord://id/token, tgram://bot/chat, ntfy://topic"
              />
            </div>
          </div>

          <div className="toolbar" style={{gap: '1rem'}}>
            <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem'}}>
              <input
                type="checkbox"
                checked={apprise.enabled}
                onChange={(e) => setApprise({...apprise, enabled: e.target.checked})}
              />
              Enable Apprise Alerts
            </label>
            <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem'}}>
              <input
                type="checkbox"
                checked={apprise.notifyOnSubmission}
                onChange={(e) =>
                  setApprise({...apprise, notifyOnSubmission: e.target.checked})
                }
              />
              Pending Approvals
            </label>
            <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem'}}>
              <input
                type="checkbox"
                checked={apprise.notifyOnReview}
                onChange={(e) => setApprise({...apprise, notifyOnReview: e.target.checked})}
              />
              Post Approved / Rejected
            </label>
            <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem'}}>
              <input
                type="checkbox"
                checked={apprise.notifyOnComment}
                onChange={(e) => setApprise({...apprise, notifyOnComment: e.target.checked})}
              />
              New Comments
            </label>
          </div>
        </form>
      )}

      {settingsTab === 'types' && user.role !== 'contributor' && (
        <form className="panel stack" onSubmit={(e) => void handleSaveContentType(e)}>
          <div className="rowBetween">
            <strong>
              {editingCtId ? 'Edit Custom Content Type' : 'Add Custom Content Type'}
            </strong>
            {editingCtId && (
              <button
                type="button"
                className="btn btnSm"
                onClick={resetContentTypeForm}
              >
                <X size={14} /> Cancel Edit
              </button>
            )}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-name">
                Sidebar Label (Exact Casing)
              </label>
              <input
                id="ct-name"
                className="input"
                required
                value={ctName}
                onChange={(e) => {
                  setCtName(e.target.value);
                  if (!editingCtId) {
                    const slugVal = e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+|-+$/g, '');
                    setCtSlug(slugVal);
                    if (!ctDir) setCtDir(slugVal);
                  }
                }}
                placeholder="6. Home Assistant Guide"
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
                placeholder="home-assistant-guide"
              />
            </div>
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-dir">Docusaurus Folder</label>
              <input
                id="ct-dir"
                className="input"
                value={ctDir}
                onChange={(e) => setCtDir(e.target.value)}
                placeholder="06-home-assistant"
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
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="ct-desc">Description</label>
              <input
                id="ct-desc"
                className="input"
                value={ctDesc}
                onChange={(e) => setCtDesc(e.target.value)}
                placeholder="Shown on category index page"
              />
            </div>
            <div style={{display: 'flex', alignItems: 'flex-end'}}>
              <button type="submit" className="btn btnPrimary" style={{width: '100%'}}>
                {editingCtId ? <Save size={15} /> : <Plus size={15} />}
                {editingCtId ? 'Save Changes' : 'Create Type'}
              </button>
            </div>
          </div>
        </form>
      )}

      {settingsTab === 'storage' && user.role === 'admin' && (
        <div className="panel stack">
          <div className="rowBetween">
            <div className="toolbar">
              <DatabaseBackup size={16} />
              <strong>SQLite + Docs Backups (.tar.gz)</strong>
            </div>
            <div className="toolbar">
              <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem'}}>
                <input
                  type="checkbox"
                  checked={autoBackupEnabled}
                  onChange={async (e) => {
                    const next = e.target.checked;
                    setAutoBackupEnabled(next);
                    await api.saveSettings({auto_backup_enabled: next});
                    setMessage(
                      next
                        ? 'Automated daily backups enabled (keeps last 7 days).'
                        : 'Automated daily backups disabled.',
                    );
                  }}
                />
                Auto Daily Backup
              </label>
              <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem'}}>
                <input
                  type="checkbox"
                  checked={autoBackupS3}
                  onChange={async (e) => {
                    const next = e.target.checked;
                    setAutoBackupS3(next);
                    await api.saveSettings({auto_backup_s3: next});
                    setMessage(
                      next
                        ? 'Daily backups will also push to S3/R2.'
                        : 'Offsite S3/R2 backup sync disabled.',
                    );
                  }}
                />
                Sync Backups to S3/R2
              </label>
              <button
                type="button"
                className="btn btnSm"
                disabled={creatingBackup}
                onClick={async () => {
                  setCreatingBackup(true);
                  setError('');
                  setMessage('');
                  try {
                    const res = await api.createBackup();
                    setMessage(`Snapshot created: ${res.filename}`);
                    await load();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Backup failed.');
                  } finally {
                    setCreatingBackup(false);
                  }
                }}
              >
                {creatingBackup ? 'Creating...' : 'Create Snapshot Now'}
              </button>
              <a
                href="/api/backups/download"
                className="btn btnPrimary btnSm"
                download
              >
                <Download size={14} /> Download Full Backup
              </a>
            </div>
          </div>
          {backups.length > 0 && (
            <div className="stack" style={{gap: '0.4rem'}}>
              {backups.slice(0, 6).map((b) => (
                <div
                  key={b.filename}
                  className="rowBetween"
                  style={{fontSize: '0.84rem', padding: '0.4rem 0.6rem', background: 'var(--surface-subtle)', borderRadius: '6px'}}
                >
                  <span>
                    <code>{b.filename}</code> ({Math.max(1, Math.round(b.size_bytes / 1024))} KB)
                    {b.sha256 && (
                      <span
                        title={`SHA-256: ${b.sha256}`}
                        style={{marginLeft: 8, fontSize: '0.72rem', color: 'var(--text-muted)'}}
                      >
                        sha256:{b.sha256.slice(0, 12)}
                      </span>
                    )}
                  </span>
                  <div className="toolbar">
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={async () => {
                        setError('');
                        setMessage('');
                        try {
                          const res = await api.pushBackupToS3(b.filename);
                          setMessage(res.detail);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'S3 upload failed.');
                        }
                      }}
                    >
                      Push to S3
                    </button>
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={async () => {
                        if (!window.confirm(`Restore docs & branding from ${b.filename}?`)) return;
                        setError('');
                        setMessage('');
                        try {
                          const res = await api.restoreBackup(b.filename);
                          setMessage(res.detail);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Restore failed.');
                        }
                      }}
                    >
                      <RotateCcw size={13} /> Restore
                    </button>
                    <a href={`/api/backups/${encodeURIComponent(b.filename)}`} className="btn btnSm" download>
                      <Download size={13} /> Download
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {settingsTab === 'types' && (
      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th>Sidebar Label (Drag to Reorder)</th>
              <th>Slug</th>
              <th>Docs Directory</th>
              <th>Default View</th>
              <th>Posts</th>
              {user.role !== 'contributor' && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {contentTypes.map((ct, idx) => (
              <tr
                key={ct.id}
                draggable={user.role !== 'contributor'}
                onDragStart={() => setDragCtIdx(idx)}
                onDragOver={(e) => {
                  if (user.role !== 'contributor') e.preventDefault();
                }}
                onDrop={() => {
                  if (dragCtIdx !== null) {
                    void moveContentTypeOrder(dragCtIdx, idx);
                    setDragCtIdx(null);
                  }
                }}
              >
                <td>
                  <div style={{display: 'flex', alignItems: 'center', gap: '0.45rem'}}>
                    {user.role !== 'contributor' && (
                      <GripVertical size={14} style={{cursor: 'grab', color: 'var(--text-muted)'}} />
                    )}
                    <strong>{ct.name}</strong>
                  </div>
                </td>
                <td>{ct.slug}</td>
                <td><code>docs/{ct.directory || '.'}</code></td>
                <td>{ct.default_view}</td>
                <td className="num">{ct.post_count ?? 0}</td>
                {user.role !== 'contributor' && (
                  <td>
                    <div className="toolbar">
                      <button
                        type="button"
                        className="btn btnSm"
                        title="Move up"
                        disabled={idx === 0}
                        onClick={() => void moveContentTypeOrder(idx, idx - 1)}
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btnSm"
                        title="Move down"
                        disabled={idx === contentTypes.length - 1}
                        onClick={() => void moveContentTypeOrder(idx, idx + 1)}
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => startEditContentType(ct)}
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                      {user.role === 'admin' && (
                        <button
                          type="button"
                          className="btn btnDanger btnSm"
                          onClick={() => void handleDeleteContentType(ct.id, ct.name)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {settingsTab === 'storage' && (
        <ServerIntegrationsPanel user={user} mode="storage" />
      )}

      {settingsTab === 'security' && (
        <>
          {user.role === 'admin' && (
            <div className="panel rowBetween">
              <div>
                <strong>Public Contributor Registration</strong>
                <div style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
                  Disable to lock down /admin so only existing users can sign in.
                </div>
              </div>
              <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.86rem'}}>
                <input
                  type="checkbox"
                  checked={registrationEnabled}
                  onChange={async (e) => {
                    const next = e.target.checked;
                    setRegistrationEnabled(next);
                    await api.saveSettings({registration_enabled: next});
                    setMessage(
                      next
                        ? 'Public Contributor registration enabled.'
                        : 'Public registration locked down (disabled).',
                    );
                  }}
                />
                {registrationEnabled ? 'Allowed' : 'Disabled (Locked)'}
              </label>
            </div>
          )}
          <SettingsToolsPanel user={user} mode="security" />
          <ServerIntegrationsPanel user={user} mode="security" />
        </>
      )}

      {settingsTab === 'integrations' && (
        <>
          {user.role === 'admin' && (
            <div className="panel stack" style={{gap: '0.75rem'}}>
              <div className="rowBetween">
                <div>
                  <strong>Production Build &amp; SEO (robots.txt + Minification)</strong>
                  <div style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
                    Control crawler rules at <code>/robots.txt</code>, dynamic <code>/sitemap.xml</code>, and minified production builds.
                  </div>
                </div>
                <label style={{display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: 600}}>
                  <input
                    type="checkbox"
                    checked={buildMinify}
                    onChange={(e) => setBuildMinify(e.target.checked)}
                  />
                  Minify Production Bundles (smaller JS/CSS, slower build)
                </label>
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="seo-robots">
                  robots.txt
                </label>
                <textarea
                  id="seo-robots"
                  className="input"
                  rows={4}
                  style={{fontFamily: 'monospace', fontSize: '0.82rem'}}
                  value={robotsTxt}
                  onChange={(e) => setRobotsTxt(e.target.value)}
                />
              </div>
              <div className="toolbar">
                <button
                  type="button"
                  className="btn btnPrimary btnSm"
                  onClick={async () => {
                    setError('');
                    setMessage('');
                    try {
                      await api.saveSeoSettings({robotsTxt, buildMinify});
                      setMessage('Saved SEO robots.txt & production build minification setting.');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to save SEO settings.');
                    }
                  }}
                >
                  <Save size={14} /> Save SEO &amp; Build Settings
                </button>
                <a href="/robots.txt" target="_blank" rel="noreferrer" className="btn btnSm">
                  View /robots.txt
                </a>
                <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="btn btnSm">
                  View /sitemap.xml
                </a>
              </div>
            </div>
          )}
          <ServerIntegrationsPanel user={user} mode="integrations" />
          <SnippetsGlossaryPanel user={user} />
          <SettingsToolsPanel user={user} mode="integrations" />
        </>
      )}
    </div>
  );
}
