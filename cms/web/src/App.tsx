import React, {useEffect, useState} from 'react';
import {startAuthentication} from '@simplewebauthn/browser';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarClock,
  CheckSquare,
  Clock,
  Columns3,
  Copy,
  Edit3,
  FileText,
  GripVertical,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Radio,
  Search,
  Settings,
  Shield,
  Sun,
  Table as TableIcon,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  type ContentType,
  type Post,
  type User,
} from './api/client';
import VisualEditor from './components/VisualEditor';
import GovernancePage from './pages/GovernancePage';
import HomepageEditorPage from './pages/HomepageEditorPage';
import MediaPage from './pages/MediaPage';
import OperationsPage from './pages/OperationsPage';
import WatchersPage from './pages/WatchersPage';

type NavTab =
  | 'content'
  | 'homepage'
  | 'watchers'
  | 'approvals'
  | 'media'
  | 'schedules'
  | 'comments'
  | 'analytics'
  | 'audit'
  | 'users'
  | 'permissions'
  | 'settings';

function statusBadgeClass(status: Post['status']): string {
  switch (status) {
    case 'published':
      return 'badge badgePublished';
    case 'pending_approval':
      return 'badge badgePending';
    case 'scheduled':
      return 'badge badgeScheduled';
    case 'rejected':
      return 'badge badgeRejected';
    default:
      return 'badge badgeDraft';
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [hasUsers, setHasUsers] = useState(true);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requires2fa, setRequires2fa] = useState(false);
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<NavTab>('content');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );

  // Content state
  const [contentTypes, setContentTypes] = useState<ContentType[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'kanban'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editingPost, setEditingPost] = useState<Post | null | 'new'>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [dragItem, setDragItem] = useState<{ctSlug: string; idx: number} | null>(null);
  const [docsBuilding, setDocsBuilding] = useState(false);
  const [docsHasPrevBuild, setDocsHasPrevBuild] = useState(false);
  const [docsBuildError, setDocsBuildError] = useState<string | null>(null);
  const [docsLogs, setDocsLogs] = useState<string[]>([]);
  const [showBuildLogs, setShowBuildLogs] = useState(false);
  const [showBuildError, setShowBuildError] = useState(true);
  const [selectedPostIds, setSelectedPostIds] = useState<number[]>([]);
  const [bulkMoveCtId, setBulkMoveCtId] = useState<number>(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const st = await api.docusaurusStatus();
        if (!active) return;
        setDocsBuilding(st.building);
        setDocsHasPrevBuild(Boolean(st.hasPreviousBuild));
        setDocsBuildError(st.lastError);
        setDocsLogs(st.logs || []);
        timer = window.setTimeout(poll, st.building ? 2000 : 12000);
      } catch {
        // ignore transient poll errors
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [user, editingPost]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  async function bootstrapAuth() {
    setAuthLoading(true);
    try {
      const setup = await api.setupStatus();
      setHasUsers(setup.hasUsers);
      setRegistrationEnabled(setup.registrationEnabled !== false);
      if (!setup.hasUsers) {
        setAuthMode('register');
      }
      const me = await api.me();
      setUser(me.user);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }

  useEffect(() => {
    void bootstrapAuth();
  }, []);

  async function loadContent() {
    if (!user) return;
    try {
      const ctRes = await api.listContentTypes();
      setContentTypes(ctRes.contentTypes);

      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (typeFilter) params.set('content_type', typeFilter);
      if (statusFilter) params.set('status', statusFilter);

      const searchRes = await api.search(params);
      setPosts(searchRes.results);
      const pendingFacet = searchRes.facets.statuses.find(
        (s) => s.status === 'pending_approval',
      );
      setPendingCount(pendingFacet?.count ?? 0);
    } catch {
      // ignore transient errors
    }
  }

  useEffect(() => {
    if (user && tab === 'content' && editingPost === null) {
      void loadContent();
    }
  }, [user, tab, searchQuery, typeFilter, statusFilter, editingPost]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    try {
      if (authMode === 'register') {
        const res = await api.register({username, email, password});
        setUser(res.user);
        setHasUsers(true);
        setPassword('');
      } else {
        const res = await api.login({
          identifier,
          password,
          totpCode: requires2fa ? totpCode.trim() : undefined,
        });
        if (res.requires2fa) {
          setRequires2fa(true);
          return;
        }
        if (res.user) {
          setUser(res.user);
          setPassword('');
          setTotpCode('');
          setRequires2fa(false);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  }

  async function handlePasskeyLogin() {
    setAuthError('');
    try {
      const {options} = await api.passkeyLoginOptions(identifier.trim());
      const assertion = await startAuthentication({
        optionsJSON: options as never,
      });
      const res = await api.passkeyLoginVerify(
        assertion,
        String(options.challenge || ''),
      );
      setUser(res.user);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Passkey sign-in failed.',
      );
    }
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setEditingPost(null);
    setTab('content');
  }

  async function openPostEditor(postId: number) {
    const res = await api.getPost(postId);
    setEditingPost(res.post);
  }

  async function handleDeletePost(postId: number) {
    await api.deletePost(postId);
    await loadContent();
  }

  function getSidebarPosition(post: Post): number {
    try {
      const fm = JSON.parse(post.frontmatter_json || '{}') as {
        sidebar_position?: number;
      };
      if (typeof fm.sidebar_position === 'number') return fm.sidebar_position;
    } catch {
      // ignore
    }
    return 9999;
  }

  function isStalePost(post: Post): boolean {
    if (post.status !== 'published' || !post.updated_at) return false;
    const updatedMs = new Date(post.updated_at.replace(' ', 'T')).getTime();
    if (Number.isNaN(updatedMs)) return false;
    return Date.now() - updatedMs > 180 * 86400 * 1000;
  }

  function togglePostSelect(id: number) {
    setSelectedPostIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function runBulkAction(
    action: 'publish' | 'move' | 'comments_on' | 'comments_off' | 'delete',
  ) {
    if (selectedPostIds.length === 0) return;
    if (
      action === 'delete' &&
      !window.confirm(`Delete ${selectedPostIds.length} selected post(s)?`)
    ) {
      return;
    }
    await api.bulkPosts({
      ids: selectedPostIds,
      action,
      content_type_id: action === 'move' ? bulkMoveCtId || contentTypes[0]?.id : undefined,
    });
    setSelectedPostIds([]);
    await loadContent();
  }

  async function handleClonePost(postId: number) {
    const res = await api.clonePost(postId);
    await loadContent();
    setEditingPost(res.post);
  }

  async function moveGroupPostOrder(
    groupPosts: Post[],
    fromIdx: number,
    toIdx: number,
  ) {
    if (toIdx < 0 || toIdx >= groupPosts.length || fromIdx === toIdx) return;
    const reordered = [...groupPosts];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    await api.reorderPosts(reordered.map((p) => p.id));
    await loadContent();
  }

  if (authLoading) {
    return (
      <div className="authPage">
        <div className="authCard" style={{textAlign: 'center'}}>
          Loading Docusaurus CMS...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="authPage">
        <form className="authCard stack" onSubmit={(e) => void handleAuthSubmit(e)}>
          <div style={{display: 'flex', alignItems: 'center', gap: '0.65rem'}}>
            <div className="brandMark">
              <Sun size={16} />
            </div>
            <div>
              <h1 style={{margin: 0, fontSize: '1.15rem'}}>Docusaurus CMS</h1>
              <div style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
                {!hasUsers
                  ? 'First account automatically becomes Admin'
                  : authMode === 'register'
                    ? 'New accounts start as Contributor'
                    : 'Sign in to manage documentation'}
              </div>
            </div>
          </div>

          {authError && <div className="alertError">{authError}</div>}

          {authMode === 'register' ? (
            <>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="reg-user">Username</label>
                <input
                  id="reg-user"
                  className="input"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                />
              </div>
              <div className="fieldGroup">
                <label className="fieldLabel" htmlFor="reg-email">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  className="input"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </>
          ) : (
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="login-id">Username or Email</label>
              <input
                id="login-id"
                className="input"
                required
                autoCapitalize="none"
                autoCorrect="off"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin or you@example.com"
              />
            </div>
          )}

          <div className="fieldGroup">
            <label className="fieldLabel" htmlFor="auth-pass">
              Password {authMode === 'register' && '(min 10 chars, Argon2id hashed)'}
            </label>
            <input
              id="auth-pass"
              type="password"
              className="input"
              required
              minLength={authMode === 'register' ? 10 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
            />
          </div>

          {authMode === 'login' && requires2fa && (
            <div className="fieldGroup">
              <label className="fieldLabel" htmlFor="auth-totp">
                Authenticator 2FA Code (6 digits)
              </label>
              <input
                id="auth-totp"
                className="input"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
              />
            </div>
          )}

          <button type="submit" className="btn btnPrimary">
            {authMode === 'register'
              ? !hasUsers
                ? 'Create Admin Account'
                : 'Register as Contributor'
              : 'Sign In'}
          </button>

          {authMode === 'login' && hasUsers && (
            <button
              type="button"
              className="btn"
              onClick={() => void handlePasskeyLogin()}
            >
              Sign in with Passkey
            </button>
          )}

          {hasUsers && registrationEnabled && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setAuthError('');
                setAuthMode(authMode === 'login' ? 'register' : 'login');
              }}
            >
              {authMode === 'login'
                ? 'Need an account? Register as Contributor'
                : 'Already have an account? Sign In'}
            </button>
          )}
        </form>
      </div>
    );
  }

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    roles?: User['role'][];
  }[] = [
    {id: 'content', label: 'Content', icon: <FileText size={16} />},
    {
      id: 'homepage',
      label: 'Homepage',
      icon: <Home size={16} />,
      roles: ['admin'],
    },
    {
      id: 'watchers',
      label: 'Live Watchers',
      icon: <Radio size={16} />,
      roles: ['admin', 'moderator'],
    },
    {
      id: 'approvals',
      label: 'Approvals',
      icon: <CheckSquare size={16} />,
      badge: pendingCount > 0 ? pendingCount : undefined,
      roles: ['admin', 'moderator'],
    },
    {id: 'media', label: 'Media Manager', icon: <ImageIcon size={16} />},
    {id: 'schedules', label: 'Scheduling', icon: <CalendarClock size={16} />},
    {
      id: 'comments',
      label: 'Comments',
      icon: <MessageSquare size={16} />,
      roles: ['admin', 'moderator'],
    },
    {id: 'analytics', label: 'Analytics', icon: <BarChart3 size={16} />},
    {
      id: 'audit',
      label: 'Audit Log',
      icon: <Activity size={16} />,
      roles: ['admin', 'moderator'],
    },
    {
      id: 'users',
      label: 'Users & Roles',
      icon: <Users size={16} />,
      roles: ['admin', 'moderator'],
    },
    {
      id: 'permissions',
      label: 'Permissions',
      icon: <Shield size={16} />,
      roles: ['admin'],
    },
    {id: 'settings', label: 'Settings', icon: <Settings size={16} />},
  ];

  const visibleNav = navItems.filter(
    (item) => !item.roles || item.roles.includes(user.role),
  );

  function selectTab(next: NavTab) {
    setEditingPost(null);
    setTab(next);
    setDrawerOpen(false);
  }

  const currentHeading =
    visibleNav.find((n) => n.id === tab)?.label || 'Content';

  return (
    <div className="appShell">
      {drawerOpen && (
        <div
          className="drawerBackdrop"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${drawerOpen ? 'sidebarOpen' : ''}`}>
        <div className="brand">
          <div className="brandMark">
            <Sun size={16} />
          </div>
          <span>Docusaurus CMS</span>
        </div>

        <nav className="navList" aria-label="CMS Navigation">
          {visibleNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`navBtn ${tab === item.id ? 'navBtnActive' : ''}`}
              onClick={() => selectTab(item.id)}
            >
              <span className="navBtnLeft">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="badge badgePending num">{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebarFooter">
          <div className="userChip">
            <div>
              <div style={{fontWeight: 600}}>{user.username}</div>
              <div style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>
                {user.role}
              </div>
            </div>
            <button
              type="button"
              className="btn btnSm"
              title="Sign Out"
              onClick={() => void handleLogout()}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      <div className="mainArea">
        <header className="topBar">
          <div className="topBarLeft">
            <button
              type="button"
              className="menuToggle"
              aria-label="Toggle Menu"
              onClick={() => setDrawerOpen((v) => !v)}
            >
              {drawerOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <h1 className="pageTitle">{currentHeading}</h1>
          </div>

          <div className="topBarActions">
            {docsBuilding ? (
              <button
                type="button"
                className="btn btnSm"
                title="Click to view live build logs"
                onClick={() => setShowBuildLogs((v) => !v)}
              >
                Rebuilding docs...
              </button>
            ) : docsBuildError ? (
              <button
                type="button"
                className="btn btnDanger btnSm"
                onClick={() => setShowBuildError((v) => !v)}
              >
                Build Error ({showBuildError ? 'Hide' : 'Show'})
              </button>
            ) : null}
            {user.role !== 'contributor' && (
              <>
                <button
                  type="button"
                  className={`btn btnSm ${showBuildLogs ? 'btnPrimary' : ''}`}
                  title="View Live Docusaurus Build Logs"
                  onClick={() => setShowBuildLogs((v) => !v)}
                >
                  <Terminal size={14} /> Logs
                </button>
                <button
                  type="button"
                  className="btn btnSm"
                  disabled={docsBuilding}
                  onClick={async () => {
                    setDocsBuilding(true);
                    setShowBuildLogs(true);
                    await api.rebuildDocusaurus();
                  }}
                >
                  Rebuild Docs
                </button>
                {docsHasPrevBuild && !docsBuilding && (
                  <button
                    type="button"
                    className="btn btnSm"
                    title="Atomically rollback live docs to the previous build snapshot"
                    onClick={async () => {
                      if (!window.confirm('Rollback live docs to the previous build snapshot?')) return;
                      await api.rollbackDocusaurusBuild();
                      setShowBuildLogs(true);
                    }}
                  >
                    Rollback
                  </button>
                )}
              </>
            )}
            <a href="/" className="btn btnSm" target="_blank" rel="noreferrer">
              View Docs
            </a>
            <button
              type="button"
              className="btn btnSm"
              aria-label="Toggle color theme"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            {tab === 'content' && editingPost === null && (
              <button
                type="button"
                className="btn btnPrimary btnSm"
                onClick={() => setEditingPost('new')}
              >
                <Plus size={15} /> New Post
              </button>
            )}
          </div>
        </header>

        <main className="contentContainer">
          {showBuildLogs && (
            <div className="panel stack" style={{marginBottom: '1rem'}}>
              <div className="rowBetween">
                <div className="toolbar">
                  <Terminal size={15} />
                  <strong>
                    Live Docusaurus Build Log {docsBuilding ? '(Running...)' : '(Idle)'}
                  </strong>
                </div>
                <div className="toolbar">
                  {docsBuilding && user.role !== 'contributor' && (
                    <button
                      type="button"
                      className="btn btnDanger btnSm"
                      onClick={async () => {
                        await api.cancelDocusaurusBuild();
                        setDocsBuilding(false);
                      }}
                    >
                      Cancel Build
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btnSm"
                    onClick={() => setShowBuildLogs(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: '0.65rem',
                  borderRadius: '6px',
                  background: '#0f172a',
                  color: '#e2e8f0',
                  overflowX: 'auto',
                  fontSize: '0.76rem',
                  maxHeight: '220px',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {docsLogs.length > 0
                  ? docsLogs.join('\n')
                  : 'No build logs yet. Trigger a rebuild to see live output.'}
              </pre>
            </div>
          )}
          {docsBuildError && showBuildError && (
            <div className="alertError stack" style={{marginBottom: '1rem'}}>
              <div className="rowBetween">
                <strong>Docusaurus Rebuild Error</strong>
                <div className="toolbar">
                  {user.role !== 'contributor' && (
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={async () => {
                        setDocsBuilding(true);
                        await api.rebuildDocusaurus();
                      }}
                    >
                      Retry Rebuild
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btnSm"
                    onClick={() => setShowBuildError(false)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: '0.65rem',
                  borderRadius: '6px',
                  background: 'rgba(0,0,0,0.08)',
                  overflowX: 'auto',
                  fontSize: '0.78rem',
                  maxHeight: '220px',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {docsBuildError}
              </pre>
            </div>
          )}
          {tab === 'content' && editingPost !== null ? (
            <VisualEditor
              post={editingPost === 'new' ? null : editingPost}
              contentTypes={contentTypes}
              user={user}
              onSaved={() => {
                setEditingPost(null);
                void loadContent();
              }}
              onClose={() => setEditingPost(null)}
            />
          ) : tab === 'content' ? (
            <div className="stack">
              <div className="panel rowBetween">
                <div className="toolbar" style={{flex: 1}}>
                  <div style={{position: 'relative', flex: 1, minWidth: '200px'}}>
                    <Search
                      size={15}
                      style={{
                        position: 'absolute',
                        left: '0.65rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)',
                      }}
                    />
                    <input
                      className="input"
                      style={{paddingLeft: '2rem'}}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Full-text search across titles, MDX, and slugs..."
                      enterKeyHint="search"
                    />
                  </div>
                  <select
                    className="select"
                    style={{width: 'auto'}}
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    <option value="">All Content Types</option>
                    {contentTypes.map((ct) => (
                      <option key={ct.id} value={ct.slug}>
                        {ct.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="select"
                    style={{width: 'auto'}}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="">All Statuses</option>
                    <option value="published">Published</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div className="toolbar">
                  <button
                    type="button"
                    className={`btn btnSm ${viewMode === 'table' ? 'btnPrimary' : ''}`}
                    title="Table View"
                    onClick={() => setViewMode('table')}
                  >
                    <TableIcon size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btnSm ${viewMode === 'grid' ? 'btnPrimary' : ''}`}
                    title="Grid View"
                    onClick={() => setViewMode('grid')}
                  >
                    <LayoutGrid size={14} />
                  </button>
                  <button
                    type="button"
                    className={`btn btnSm ${viewMode === 'kanban' ? 'btnPrimary' : ''}`}
                    title="Kanban View"
                    onClick={() => setViewMode('kanban')}
                  >
                    <Columns3 size={14} />
                  </button>
                </div>
              </div>

              {user.role !== 'contributor' && selectedPostIds.length > 0 && (
                <div className="panel rowBetween">
                  <strong>{selectedPostIds.length} post(s) selected</strong>
                  <div className="toolbar">
                    <button
                      type="button"
                      className="btn btnPrimary btnSm"
                      onClick={() => void runBulkAction('publish')}
                    >
                      Publish Selected
                    </button>
                    <select
                      className="select"
                      style={{width: 'auto', fontSize: '0.8rem'}}
                      value={bulkMoveCtId || contentTypes[0]?.id || 0}
                      onChange={(e) => setBulkMoveCtId(Number(e.target.value))}
                    >
                      {contentTypes.map((ct) => (
                        <option key={ct.id} value={ct.id}>
                          Move to: {ct.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={() => void runBulkAction('move')}
                    >
                      Move
                    </button>
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={() => void runBulkAction('comments_on')}
                    >
                      Comments On
                    </button>
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={() => void runBulkAction('comments_off')}
                    >
                      Comments Off
                    </button>
                    <button
                      type="button"
                      className="btn btnDanger btnSm"
                      onClick={() => void runBulkAction('delete')}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={() => setSelectedPostIds([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {viewMode === 'table' && (
                <div className="stack">
                  {posts.length === 0 ? (
                    <div className="panel" style={{textAlign: 'center', color: 'var(--text-muted)'}}>
                      No posts match your current filters.
                    </div>
                  ) : (
                    contentTypes
                      .filter((ct) => !typeFilter || ct.slug === typeFilter)
                      .map((ct) => {
                        const groupPosts = posts
                          .filter((p) => p.content_type_slug === ct.slug)
                          .sort(
                            (a, b) =>
                              getSidebarPosition(a) - getSidebarPosition(b) ||
                              a.id - b.id,
                          );
                        if (groupPosts.length === 0 && (searchQuery || statusFilter)) {
                          return null;
                        }
                        return (
                          <div key={ct.id} className="panel stack" style={{gap: '0.65rem'}}>
                            <div className="rowBetween">
                              <div>
                                <strong>{ct.name}</strong>{' '}
                                <span className="badge badgeDraft num">
                                  {groupPosts.length}
                                </span>
                                <div style={{fontSize: '0.78rem', color: 'var(--text-muted)'}}>
                                  Folder: <code>docs/{ct.directory || '.'}</code>
                                  {user.role !== 'contributor' &&
                                    groupPosts.length > 1 &&
                                    ' · Drag rows or use arrows to reorder sidebar'}
                                </div>
                              </div>
                            </div>

                            {groupPosts.length === 0 ? (
                              <div style={{fontSize: '0.84rem', color: 'var(--text-muted)'}}>
                                No posts in this category yet.
                              </div>
                            ) : (
                              <div className="tableWrap">
                                <table className="table">
                                  <thead>
                                    <tr>
                                      <th>Title</th>
                                      <th>Status</th>
                                      <th>Comments</th>
                                      <th>Updated</th>
                                      <th>Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {groupPosts.map((p, idx) => (
                                      <tr
                                        key={p.id}
                                        draggable={user.role !== 'contributor'}
                                        onDragStart={() =>
                                          setDragItem({ctSlug: ct.slug, idx})
                                        }
                                        onDragOver={(e) => {
                                          if (
                                            user.role !== 'contributor' &&
                                            dragItem?.ctSlug === ct.slug
                                          ) {
                                            e.preventDefault();
                                          }
                                        }}
                                        onDrop={() => {
                                          if (
                                            dragItem &&
                                            dragItem.ctSlug === ct.slug
                                          ) {
                                            void moveGroupPostOrder(
                                              groupPosts,
                                              dragItem.idx,
                                              idx,
                                            );
                                            setDragItem(null);
                                          }
                                        }}
                                      >
                                        <td>
                                          <div style={{display: 'flex', alignItems: 'center', gap: '0.45rem'}}>
                                            {user.role !== 'contributor' && (
                                              <>
                                                <input
                                                  type="checkbox"
                                                  checked={selectedPostIds.includes(p.id)}
                                                  onChange={() => togglePostSelect(p.id)}
                                                  aria-label={`Select ${p.title}`}
                                                />
                                                <GripVertical
                                                  size={14}
                                                  style={{
                                                    cursor: 'grab',
                                                    color: 'var(--text-muted)',
                                                    flexShrink: 0,
                                                  }}
                                                />
                                              </>
                                            )}
                                            <div>
                                              <div style={{display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap'}}>
                                                <strong>{p.title}</strong>
                                                {isStalePost(p) && (
                                                  <span className="badge badgePending" title="Not updated in 180+ days">
                                                    <Clock size={11} /> Needs Review
                                                  </span>
                                                )}
                                              </div>
                                              <div style={{fontSize: '0.78rem', color: 'var(--text-muted)'}}>
                                                /{p.slug}
                                              </div>
                                            </div>
                                          </div>
                                        </td>
                                        <td>
                                          <span className={statusBadgeClass(p.status)}>
                                            {p.status.replace('_', ' ')}
                                          </span>
                                        </td>
                                        <td>{p.comments_enabled ? 'Enabled' : 'Disabled'}</td>
                                        <td className="num" style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
                                          {p.updated_at?.slice(0, 10)}
                                        </td>
                                        <td>
                                          <div className="toolbar">
                                            {user.role !== 'contributor' && groupPosts.length > 1 && (
                                              <>
                                                <button
                                                  type="button"
                                                  className="btn btnSm"
                                                  title="Move up"
                                                  disabled={idx === 0}
                                                  onClick={() =>
                                                    void moveGroupPostOrder(
                                                      groupPosts,
                                                      idx,
                                                      idx - 1,
                                                    )
                                                  }
                                                >
                                                  <ArrowUp size={12} />
                                                </button>
                                                <button
                                                  type="button"
                                                  className="btn btnSm"
                                                  title="Move down"
                                                  disabled={idx === groupPosts.length - 1}
                                                  onClick={() =>
                                                    void moveGroupPostOrder(
                                                      groupPosts,
                                                      idx,
                                                      idx + 1,
                                                    )
                                                  }
                                                >
                                                  <ArrowDown size={12} />
                                                </button>
                                              </>
                                            )}
                                            <button
                                              type="button"
                                              className="btn btnSm"
                                              onClick={() => void openPostEditor(p.id)}
                                            >
                                              <Edit3 size={13} /> Edit
                                            </button>
                                            <button
                                              type="button"
                                              className="btn btnSm"
                                              title="Clone post into a new draft"
                                              onClick={() => void handleClonePost(p.id)}
                                            >
                                              <Copy size={13} />
                                            </button>
                                            {(user.role !== 'contributor' || p.author_id === user.id) && (
                                              <button
                                                type="button"
                                                className="btn btnDanger btnSm"
                                                onClick={() => void handleDeletePost(p.id)}
                                              >
                                                <Trash2 size={13} />
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        );
                      })
                  )}
                </div>
              )}

              {viewMode === 'grid' && (
                <div className="cardGrid">
                  {posts.map((p) => (
                    <div key={p.id} className="panel stack" style={{gap: '0.6rem'}}>
                      <div className="rowBetween">
                        <span className={statusBadgeClass(p.status)}>
                          {p.status.replace('_', ' ')}
                        </span>
                        <span style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>
                          {p.content_type_name}
                        </span>
                      </div>
                      <strong>{p.title}</strong>
                      <p style={{margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', flex: 1}}>
                        {p.excerpt || `/${p.slug}`}
                      </p>
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => void openPostEditor(p.id)}
                      >
                        <Edit3 size={13} /> Open Editor
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {viewMode === 'kanban' && (
                <div className="kanbanGrid">
                  {(['draft', 'pending_approval', 'scheduled', 'published'] as const).map(
                    (col) => {
                      const colPosts = posts.filter((p) => p.status === col);
                      return (
                        <div key={col} className="kanbanCol">
                          <div className="rowBetween">
                            <strong style={{fontSize: '0.85rem', textTransform: 'capitalize'}}>
                              {col.replace('_', ' ')}
                            </strong>
                            <span className="badge badgeDraft num">{colPosts.length}</span>
                          </div>
                          {colPosts.map((p) => (
                            <div key={p.id} className="panel stack" style={{gap: '0.45rem', padding: '0.7rem'}}>
                              <strong style={{fontSize: '0.86rem'}}>{p.title}</strong>
                              <span style={{fontSize: '0.76rem', color: 'var(--text-muted)'}}>
                                {p.content_type_name}
                              </span>
                              <button
                                type="button"
                                className="btn btnSm"
                                onClick={() => void openPostEditor(p.id)}
                              >
                                Edit
                              </button>
                            </div>
                          ))}
                        </div>
                      );
                    },
                  )}
                </div>
              )}
            </div>
          ) : tab === 'homepage' ? (
            <HomepageEditorPage />
          ) : tab === 'watchers' ? (
            <WatchersPage />
          ) : tab === 'media' ? (
            <MediaPage user={user} />
          ) : tab === 'approvals' || tab === 'users' || tab === 'permissions' ? (
            <GovernancePage
              user={user}
              section={tab}
              onUserUpdated={() => void bootstrapAuth()}
              onOpenEditor={(post) => {
                setTab('content');
                setEditingPost(post);
              }}
            />
          ) : (
            <OperationsPage
              user={user}
              section={tab}
              contentTypes={contentTypes}
              onContentTypesChanged={() => void loadContent()}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobileBottomBar" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobileTabBtn ${tab === 'content' ? 'mobileTabBtnActive' : ''}`}
          onClick={() => selectTab('content')}
        >
          <FileText size={18} />
          <span>Docs</span>
        </button>
        <button
          type="button"
          className={`mobileTabBtn ${tab === 'media' ? 'mobileTabBtnActive' : ''}`}
          onClick={() => selectTab('media')}
        >
          <ImageIcon size={18} />
          <span>Media</span>
        </button>
        <button
          type="button"
          className={`mobileTabBtn ${tab === 'schedules' ? 'mobileTabBtnActive' : ''}`}
          onClick={() => selectTab('schedules')}
        >
          <CalendarClock size={18} />
          <span>Schedule</span>
        </button>
        <button
          type="button"
          className={`mobileTabBtn ${tab === 'analytics' ? 'mobileTabBtnActive' : ''}`}
          onClick={() => selectTab('analytics')}
        >
          <BarChart3 size={18} />
          <span>Stats</span>
        </button>
        <button
          type="button"
          className={`mobileTabBtn ${drawerOpen ? 'mobileTabBtnActive' : ''}`}
          onClick={() => setDrawerOpen((v) => !v)}
        >
          <Menu size={18} />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
