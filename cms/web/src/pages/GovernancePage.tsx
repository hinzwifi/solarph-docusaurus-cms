import React, {useEffect, useState} from 'react';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import {
  ArrowRightLeft,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  GitCompare,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {Marked} from 'marked';
import {
  api,
  type PermissionRow,
  type Post,
  type PostRevision,
  type User,
} from '../api/client';
import DiffViewer from '../components/DiffViewer';

const previewMarked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    code({text, lang}) {
      const language = lang && hljs.getLanguage(lang) ? lang : 'plaintext';
      const highlighted = hljs.highlight(text, {language}).value;
      return `<pre><code class="hljs language-${language}">${highlighted}</code></pre>`;
    },
  },
});

interface Props {
  user: User;
  section: 'approvals' | 'users' | 'permissions';
  onUserUpdated: () => void;
  onOpenEditor?: (post: Post) => void;
}

export default function GovernancePage({
  user,
  section,
  onUserUpdated,
  onOpenEditor,
}: Props) {
  const [pendingPosts, setPendingPosts] = useState<Post[]>([]);
  const [previewPostId, setPreviewPostId] = useState<number | null>(null);
  const [diffPostId, setDiffPostId] = useState<number | null>(null);
  const [diffRevisions, setDiffRevisions] = useState<Record<number, PostRevision[]>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [users, setUsers] = useState<User[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [transferTarget, setTransferTarget] = useState<number>(0);
  const [transferPassword, setTransferPassword] = useState('');
  const [selfRole, setSelfRole] = useState<'moderator' | 'contributor'>('moderator');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      if (section === 'approvals') {
        const params = new URLSearchParams({status: 'pending_approval'});
        const res = await api.listPosts(params);
        setPendingPosts(res.posts);
      } else if (section === 'users') {
        const res = await api.listUsers();
        setUsers(res.users);
        const firstMod = res.users.find((u) => u.role === 'moderator');
        if (firstMod) setTransferTarget(firstMod.id);
      } else {
        const res = await api.listPermissions();
        setPermissions(res.permissions);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data.');
    }
  }

  useEffect(() => {
    void load();
  }, [section]);

  async function handleReview(
    postId: number,
    decision: 'approve_publish' | 'approve_include' | 'reject',
  ) {
    setError('');
    setMessage('');
    try {
      await api.reviewPost(postId, decision, reviewNotes[postId] || '');
      setMessage(
        decision === 'reject'
          ? 'Post rejected with review notes.'
          : 'Post approved and published to Docusaurus.',
      );
      if (previewPostId === postId) setPreviewPostId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed.');
    }
  }

  async function handleRoleChange(targetId: number, role: 'moderator' | 'contributor') {
    setError('');
    setMessage('');
    try {
      await api.updateUserRole(targetId, role);
      setMessage(`Updated user role to ${role}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    }
  }

  async function handleTransferAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.transferAdmin({
        targetUserId: transferTarget,
        currentPassword: transferPassword,
        newRoleForSelf: selfRole,
      });
      setTransferPassword('');
      setMessage('Admin role handed down successfully.');
      onUserUpdated();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin transfer failed.');
    }
  }

  async function togglePermission(
    row: PermissionRow,
    field:
      | 'can_create'
      | 'can_read'
      | 'can_update'
      | 'can_delete'
      | 'can_publish'
      | 'can_moderate',
  ) {
    if (user.role !== 'admin' || row.role === 'admin') return;
    setError('');
    try {
      await api.updatePermission({
        role: row.role,
        content_type_id: row.content_type_id,
        can_create: Boolean(field === 'can_create' ? !row.can_create : row.can_create),
        can_read: Boolean(field === 'can_read' ? !row.can_read : row.can_read),
        can_update: Boolean(field === 'can_update' ? !row.can_update : row.can_update),
        can_delete: Boolean(field === 'can_delete' ? !row.can_delete : row.can_delete),
        can_publish: Boolean(field === 'can_publish' ? !row.can_publish : row.can_publish),
        can_moderate: Boolean(field === 'can_moderate' ? !row.can_moderate : row.can_moderate),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Permission update failed.');
    }
  }

  if (section === 'approvals') {
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {message && <div className="alertSuccess">{message}</div>}

        {pendingPosts.length === 0 ? (
          <div className="panel" style={{textAlign: 'center', color: 'var(--text-muted)'}}>
            No contributor submissions waiting for approval.
          </div>
        ) : (
          pendingPosts.map((post) => {
            const isPreviewOpen = previewPostId === post.id;
            const renderedHtml = isPreviewOpen
              ? DOMPurify.sanitize(previewMarked.parse(post.body_mdx || '') as string)
              : '';
            return (
              <div key={post.id} className="panel stack">
                <div className="rowBetween">
                  <div>
                    <strong>{post.title}</strong>
                    <div style={{fontSize: '0.82rem', color: 'var(--text-muted)'}}>
                      By {post.author_username || 'contributor'} • {post.content_type_name} • /{post.slug}
                    </div>
                  </div>
                  <div className="toolbar">
                    <button
                      type="button"
                      className={`btn btnSm ${isPreviewOpen ? 'btnPrimary' : ''}`}
                      onClick={() => {
                        setDiffPostId(null);
                        setPreviewPostId(isPreviewOpen ? null : post.id);
                      }}
                    >
                      {isPreviewOpen ? <EyeOff size={14} /> : <Eye size={14} />}
                      {isPreviewOpen ? 'Hide Preview' : 'Open Preview'}
                    </button>
                    <button
                      type="button"
                      className={`btn btnSm ${diffPostId === post.id ? 'btnPrimary' : ''}`}
                      onClick={async () => {
                        if (diffPostId === post.id) {
                          setDiffPostId(null);
                          return;
                        }
                        setPreviewPostId(null);
                        setDiffPostId(post.id);
                        if (!diffRevisions[post.id]) {
                          try {
                            const r = await api.listRevisions(post.id);
                            setDiffRevisions((prev) => ({...prev, [post.id]: r.revisions}));
                          } catch {
                            // ignore
                          }
                        }
                      }}
                    >
                      <GitCompare size={14} /> Diff
                    </button>
                    {onOpenEditor && (
                      <button
                        type="button"
                        className="btn btnSm"
                        onClick={() => onOpenEditor(post)}
                      >
                        <Edit3 size={14} /> Edit
                      </button>
                    )}
                    <span className="badge badgePending">Pending Approval</span>
                  </div>
                </div>

                {diffPostId === post.id ? (
                  <DiffViewer
                    beforeLabel={
                      diffRevisions[post.id]?.[1]
                        ? `Previous Rev #${diffRevisions[post.id][1].id}`
                        : 'Empty (New Post)'
                    }
                    afterLabel="Submitted Version"
                    beforeText={diffRevisions[post.id]?.[1]?.body_mdx || ''}
                    afterText={post.body_mdx || ''}
                  />
                ) : !isPreviewOpen ? (
                  <p style={{margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)'}}>
                    {post.excerpt || post.body_mdx.slice(0, 220)}
                  </p>
                ) : (
                  <div className="editorPane">
                    <div className="editorToolbar">
                      <span style={{fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)'}}>
                        Full Rendered Preview — /{post.slug} • Comments: {post.comments_enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div
                      className="previewPane"
                      dangerouslySetInnerHTML={{__html: renderedHtml}}
                    />
                  </div>
                )}

                <input
                  className="input"
                  placeholder="Optional review notes for contributor..."
                  value={reviewNotes[post.id] || ''}
                  onChange={(e) =>
                    setReviewNotes((prev) => ({...prev, [post.id]: e.target.value}))
                  }
                />
                {user.role !== 'contributor' && (
                  <div className="toolbar">
                    <button
                      type="button"
                      className="btn btnPrimary btnSm"
                      onClick={() => void handleReview(post.id, 'approve_publish')}
                    >
                      <CheckCircle2 size={14} /> Approve &amp; Publish
                    </button>
                    <button
                      type="button"
                      className="btn btnSm"
                      onClick={() => void handleReview(post.id, 'approve_include')}
                    >
                      <ShieldCheck size={14} /> Include in Docs
                    </button>
                    <button
                      type="button"
                      className="btn btnDanger btnSm"
                      onClick={() => void handleReview(post.id, 'reject')}
                    >
                      <XCircle size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }

  if (section === 'users') {
    const moderators = users.filter((u) => u.role === 'moderator');
    const showEmails = user.role === 'admin';
    return (
      <div className="stack">
        {error && <div className="alertError">{error}</div>}
        {message && <div className="alertSuccess">{message}</div>}

        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Username</th>
                {showEmails && <th>Email</th>}
                <th>Role</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.username}</strong></td>
                  {showEmails && <td>{u.email || '—'}</td>}
                  <td>
                    <span
                      className={`badge ${
                        u.role === 'admin'
                          ? 'badgePublished'
                          : u.role === 'moderator'
                            ? 'badgeScheduled'
                            : 'badgeDraft'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td>
                    {user.role === 'admin' && u.role !== 'admin' ? (
                      u.role === 'contributor' ? (
                        <button
                          type="button"
                          className="btn btnSm"
                          onClick={() => void handleRoleChange(u.id, 'moderator')}
                        >
                          <UserCheck size={14} /> Promote to Moderator
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btnSm"
                          onClick={() => void handleRoleChange(u.id, 'contributor')}
                        >
                          Demote to Contributor
                        </button>
                      )
                    ) : (
                      <span style={{color: 'var(--text-muted)', fontSize: '0.82rem'}}>
                        {u.id === user.id ? 'Current session' : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {user.role === 'admin' && (
          <form className="panel stack" onSubmit={(e) => void handleTransferAdmin(e)}>
            <div className="rowBetween">
              <div>
                <strong>Hand Down Admin Role</strong>
                <div style={{fontSize: '0.84rem', color: 'var(--text-muted)'}}>
                  Transfer full Administrator ownership to an active Moderator before stepping down.
                </div>
              </div>
              <ArrowRightLeft size={18} color="var(--accent)" />
            </div>

            {moderators.length === 0 ? (
              <p style={{margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)'}}>
                Promote a Contributor to Moderator first before transferring Admin ownership.
              </p>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '0.75rem',
                }}
              >
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="tr-target">New Admin (Moderator)</label>
                  <select
                    id="tr-target"
                    className="select"
                    value={transferTarget}
                    onChange={(e) => setTransferTarget(Number(e.target.value))}
                  >
                    {moderators.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.username} {m.email ? `(${m.email})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="tr-self">Your New Role</label>
                  <select
                    id="tr-self"
                    className="select"
                    value={selfRole}
                    onChange={(e) =>
                      setSelfRole(e.target.value as 'moderator' | 'contributor')
                    }
                  >
                    <option value="moderator">Step down to Moderator</option>
                    <option value="contributor">Step down to Contributor</option>
                  </select>
                </div>
                <div className="fieldGroup">
                  <label className="fieldLabel" htmlFor="tr-pass">Confirm Your Password</label>
                  <input
                    id="tr-pass"
                    type="password"
                    className="input"
                    required
                    value={transferPassword}
                    onChange={(e) => setTransferPassword(e.target.value)}
                    placeholder="Enter current admin password"
                  />
                </div>
                <div style={{display: 'flex', alignItems: 'flex-end'}}>
                  <button type="submit" className="btn btnPrimary" style={{width: '100%'}}>
                    Transfer Admin
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      {error && <div className="alertError">{error}</div>}
      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th>Content Type</th>
              <th>Role</th>
              <th>Create</th>
              <th>Read</th>
              <th>Update</th>
              <th>Delete</th>
              <th>Publish</th>
              <th>Moderate</th>
            </tr>
          </thead>
          <tbody>
            {permissions.map((row) => (
              <tr key={row.id}>
                <td><strong>{row.content_type_name}</strong></td>
                <td><span className="badge badgeDraft">{row.role}</span></td>
                {(
                  [
                    'can_create',
                    'can_read',
                    'can_update',
                    'can_delete',
                    'can_publish',
                    'can_moderate',
                  ] as const
                ).map((field) => (
                  <td key={field}>
                    <input
                      type="checkbox"
                      checked={Boolean(row[field])}
                      disabled={user.role !== 'admin' || row.role === 'admin'}
                      onChange={() => void togglePermission(row, field)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
