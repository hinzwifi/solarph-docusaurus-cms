import React, {useEffect, useMemo, useState} from 'react';
import styles from './CmsComments.module.css';

interface CommentRecord {
  id: number;
  parent_id: number | null;
  author_name: string;
  avatar_seed: string;
  body: string;
  created_at: string;
  like_count: number;
  liked_by_me: number | boolean;
  is_pinned?: number | boolean;
  is_staff?: number | boolean;
}

interface RelatedGuide {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content_type_name: string;
}

interface AnonIdentity {
  username: string;
  seed: string;
}

type SortMode = 'popular' | 'newest' | 'oldest';

interface Props {
  postSlug: string;
}

const STORAGE_KEY = 'solarph_anon_identity_v1';
const PAGE_SIZE = 10;

const ADJECTIVES = [
  'Solar',
  'Bright',
  'Steady',
  'Swift',
  'Calm',
  'Amber',
  'Peak',
  'Clear',
  'Spark',
  'Silent',
  'Civic',
  'Breezy',
  'Golden',
  'Pacific',
  'Coastal',
  'Summit',
];

const NOUNS = [
  'Kite',
  'Finch',
  'Heron',
  'Gecko',
  'Maya',
  'Tarsier',
  'Breeze',
  'Prism',
  'Beacon',
  'Lantern',
  'Grid',
  'Volt',
  'Ray',
  'Harbor',
  'Trail',
  'Cove',
];

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function getDeviceSpecFingerprint(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'ssr-fallback';
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    maxTouchPoints?: number;
  };
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      : '';
  const parts = [
    nav.userAgent || '',
    nav.platform || '',
    nav.language || '',
    String(window.screen?.width || 0),
    String(window.screen?.height || 0),
    String(window.devicePixelRatio || 1),
    String(nav.hardwareConcurrency || 0),
    String(nav.deviceMemory || 0),
    String(nav.maxTouchPoints || 0),
    tz,
  ];
  return parts.join('|');
}

function getOrCreateAnonIdentity(): AnonIdentity {
  if (typeof window === 'undefined') {
    return {username: 'SolarGuest-0000', seed: 'solar-guest'};
  }
  try {
    const cached = window.localStorage.getItem(STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as AnonIdentity;
      if (parsed?.username && parsed?.seed) {
        return parsed;
      }
    }
  } catch {
    // Fallback if storage unavailable
  }

  const fingerprint = getDeviceSpecFingerprint();
  const h1 = fnv1aHash(fingerprint);
  const h2 = fnv1aHash(`seed:${fingerprint}`);

  const adj = ADJECTIVES[h1 % ADJECTIVES.length];
  const noun = NOUNS[(h1 >>> 8) % NOUNS.length];
  const suffix = String((h2 % 9000) + 1000);
  const identity: AnonIdentity = {
    username: `${adj}${noun}-${suffix}`,
    seed: `${h1.toString(16)}-${h2.toString(16)}`,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // Ignore private mode storage failures
  }
  return identity;
}

function GitHubIdenticon({seed, size = 32}: {seed: string; size?: number}) {
  const hash1 = fnv1aHash(seed || 'anon');
  const hash2 = fnv1aHash(`color:${seed || 'anon'}`);
  const hue = hash2 % 360;
  const fg = `hsl(${hue}, 58%, 46%)`;
  const bg = `hsl(${hue}, 30%, 94%)`;

  const cells: {x: number; y: number}[] = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const bitIndex = row * 3 + col;
      const on = ((hash1 >>> bitIndex) & 1) === 1;
      if (on) {
        cells.push({x: col, y: row});
        if (col !== 2) {
          cells.push({x: 4 - col, y: row});
        }
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 6 6"
      className={styles.avatar}
      aria-hidden="true"
    >
      <rect width="6" height="6" fill={bg} />
      {cells.map((c) => (
        <rect
          key={`${c.x}-${c.y}`}
          x={c.x + 0.5}
          y={c.y + 0.5}
          width="1"
          height="1"
          fill={fg}
        />
      ))}
    </svg>
  );
}

function HeartIcon({filled}: {filled: boolean}) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );
}

interface ThreadNode extends CommentRecord {
  replies: ThreadNode[];
}

function countAllReplies(node: ThreadNode): number {
  let count = node.replies.length;
  for (const r of node.replies) count += countAllReplies(r);
  return count;
}

function buildCommentTree(flat: CommentRecord[], sortMode: SortMode): ThreadNode[] {
  const byId = new Map<number, ThreadNode>();
  for (const item of flat) {
    byId.set(item.id, {...item, replies: []});
  }
  const roots: ThreadNode[] = [];
  for (const node of byId.values()) {
    if (node.parent_id && byId.has(node.parent_id)) {
      byId.get(node.parent_id)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  roots.sort((a, b) => {
    const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
    if (pinDiff !== 0) return pinDiff;
    if (sortMode === 'popular') {
      const likeDiff = (b.like_count || 0) - (a.like_count || 0);
      if (likeDiff !== 0) return likeDiff;
      const replyDiff = countAllReplies(b) - countAllReplies(a);
      if (replyDiff !== 0) return replyDiff;
      return b.created_at.localeCompare(a.created_at);
    }
    if (sortMode === 'newest') {
      return b.created_at.localeCompare(a.created_at);
    }
    // oldest -> newest
    return a.created_at.localeCompare(b.created_at);
  });

  return roots;
}

export default function CmsComments({postSlug}: Props): React.ReactElement | null {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [identity, setIdentity] = useState<AnonIdentity>({
    username: 'SolarGuest-0000',
    seed: 'solar-guest',
  });
  const [sortMode, setSortMode] = useState<SortMode>('popular');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [body, setBody] = useState('');
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [fbHelpful, setFbHelpful] = useState(0);
  const [fbNotHelpful, setFbNotHelpful] = useState(0);
  const [fbMyVote, setFbMyVote] = useState<boolean | null>(null);
  const [fbNote, setFbNote] = useState('');
  const [fbSaved, setFbSaved] = useState(false);
  const [related, setRelated] = useState<RelatedGuide[]>([]);
  const [readStats, setReadStats] = useState<{words: number; minutes: number} | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<number[]>([]);

  useEffect(() => {
    const anon = getOrCreateAnonIdentity();
    setIdentity(anon);
    let active = true;
    const encodedSlug = encodeURIComponent(postSlug);
    const encodedSeed = encodeURIComponent(anon.seed);

    fetch('/api/analytics/track', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({path: `/docs/${postSlug}`, event_type: 'page_view'}),
    }).catch(() => {});

    fetch(`/api/feedback?post_slug=${encodedSlug}&voter_seed=${encodedSeed}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {helpful?: number; notHelpful?: number; myVote?: boolean | null} | null) => {
        if (!active || !data) return;
        setFbHelpful(data.helpful || 0);
        setFbNotHelpful(data.notHelpful || 0);
        setFbMyVote(data.myVote ?? null);
      })
      .catch(() => {});

    fetch(`/api/comments?post_slug=${encodedSlug}&voter_seed=${encodedSeed}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {comments_enabled?: boolean; comments?: CommentRecord[]} | null) => {
        if (!active || !data) return;
        setEnabled(Boolean(data.comments_enabled));
        setComments(data.comments || []);
      })
      .catch(() => {});

    fetch(`/api/posts/related?slug=${encodedSlug}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {related?: RelatedGuide[]} | null) => {
        if (!active || !data) return;
        setRelated(data.related || []);
      })
      .catch(() => {});

    // #18 Reading Time & Word Count
    if (typeof document !== 'undefined') {
      const md = document.querySelector('article .markdown');
      if (md?.textContent) {
        const words = md.textContent.trim().split(/\s+/).filter(Boolean).length;
        if (words > 0) {
          setReadStats({words, minutes: Math.max(1, Math.ceil(words / 200))});
        }
      }
    }

    // #10 Image Click-to-Zoom Lightbox on doc images
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'IMG' && target.closest('article .markdown')) {
        const src = (target as HTMLImageElement).currentSrc || (target as HTMLImageElement).src;
        if (src) setLightboxSrc(src);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      active = false;
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [postSlug]);

  const sortedTree = useMemo(
    () => buildCommentTree(comments, sortMode),
    [comments, sortMode],
  );

  async function submitFeedback(helpful: boolean, noteText = '') {
    setFbSaved(false);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          post_slug: postSlug,
          voter_seed: identity.seed,
          helpful,
          note: noteText,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        helpful: number;
        notHelpful: number;
        myVote: boolean;
      };
      setFbHelpful(data.helpful);
      setFbNotHelpful(data.notHelpful);
      setFbMyVote(data.myVote);
      if (noteText) {
        setFbNote('');
        setFbSaved(true);
      }
    } catch {
      // ignore
    }
  }

  const feedbackWidget = (
    <div className={styles.feedbackCard} aria-label="Guide feedback">
      <div className={styles.feedbackRow}>
        <span className={styles.feedbackTitle}>Was this guide helpful?</span>
        <div className={styles.feedbackBtns}>
          <button
            type="button"
            className={`${styles.feedbackBtn} ${fbMyVote === true ? styles.feedbackBtnActive : ''}`}
            onClick={() => void submitFeedback(true)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M7 10v12" />
              <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
            </svg>
            <span>Yes ({fbHelpful})</span>
          </button>
          <button
            type="button"
            className={`${styles.feedbackBtn} ${fbMyVote === false ? styles.feedbackBtnActive : ''}`}
            onClick={() => void submitFeedback(false)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 14V2" />
              <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
            </svg>
            <span>Needs work ({fbNotHelpful})</span>
          </button>
        </div>
      </div>
      {fbMyVote !== null && (
        <form
          className={styles.feedbackNoteRow}
          onSubmit={(e) => {
            e.preventDefault();
            if (fbNote.trim()) void submitFeedback(fbMyVote, fbNote.trim());
          }}
        >
          <input
            className={styles.feedbackInput}
            value={fbNote}
            onChange={(e) => setFbNote(e.target.value)}
            placeholder="Optional: Tell us what we can improve on this page..."
          />
          <button type="submit" className={styles.submitBtn}>
            Send Feedback
          </button>
          {fbSaved && <small style={{alignSelf: 'center'}}>Thanks for the feedback!</small>}
        </form>
      )}
    </div>
  );

  const lightboxOverlay = lightboxSrc ? (
    <div
      className={styles.lightboxBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Image zoom preview"
      onClick={() => setLightboxSrc(null)}
    >
      <button
        type="button"
        className={styles.lightboxClose}
        onClick={() => setLightboxSrc(null)}
        aria-label="Close image preview"
      >
        Close
      </button>
      <img
        src={lightboxSrc}
        alt="Zoomed guide visual"
        className={styles.lightboxImg}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  ) : null;

  const relatedSection = related.length > 0 ? (
    <section className={styles.relatedBox} aria-label="Related guides">
      <div className={styles.relatedHeader}>
        <h3 className={styles.heading}>Related Guides</h3>
        {readStats && (
          <span className={styles.readStatsPill}>
            {readStats.minutes} min read · {readStats.words.toLocaleString()} words
          </span>
        )}
      </div>
      <div className={styles.relatedGrid}>
        {related.map((item) => {
          const cleanPath = item.slug
            .split('/')
            .map((s) => s.replace(/^\d+-/, ''))
            .join('/');
          return (
            <a key={item.id} href={`/docs/${cleanPath}`} className={styles.relatedCard}>
              <span className={styles.relatedCategory}>{item.content_type_name}</span>
              <strong className={styles.relatedTitle}>{item.title}</strong>
              {item.excerpt && <p className={styles.relatedExcerpt}>{item.excerpt}</p>}
            </a>
          );
        })}
      </div>
    </section>
  ) : readStats ? (
    <div className={styles.readStatsRow}>
      <span className={styles.readStatsPill}>
        {readStats.minutes} min read · {readStats.words.toLocaleString()} words
      </span>
    </div>
  ) : null;

  if (!enabled) {
    return (
      <>
        {lightboxOverlay}
        {relatedSection}
        {feedbackWidget}
      </>
    );
  }

  const visibleRoots = sortedTree.slice(0, visibleCount);
  const remainingRoots = Math.max(0, sortedTree.length - visibleCount);

  async function postComment(text: string, parentId: number | null) {
    setStatusMsg('');
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          post_slug: postSlug,
          parent_id: parentId,
          author_name: identity.username,
          avatar_seed: identity.seed,
          body: trimmed,
        }),
      });
      const data = (await res.json()) as {comment?: CommentRecord; error?: string};
      if (!res.ok) {
        setStatusMsg(data.error || 'Could not submit comment.');
        return;
      }
      if (data.comment) {
        setComments((prev) => [...prev, data.comment!]);
      }
      if (parentId) {
        setReplyBody('');
        setReplyingToId(null);
      } else {
        setBody('');
      }
      setStatusMsg(parentId ? 'Reply posted.' : 'Comment posted.');
    } catch {
      setStatusMsg('CMS server is unavailable.');
    }
  }

  async function toggleLike(commentId: number) {
    try {
      const res = await fetch(`/api/comments/${commentId}/like`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({voter_seed: identity.seed}),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {liked: boolean; like_count: number};
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? {...c, like_count: data.like_count, liked_by_me: data.liked ? 1 : 0}
            : c,
        ),
      );
    } catch {
      // ignore transient network errors
    }
  }

  async function reportComment(commentId: number) {
    if (reportedIds.includes(commentId)) return;
    try {
      const res = await fetch(`/api/comments/${commentId}/report`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({reason: 'Flagged by reader'}),
      });
      if (res.ok) {
        setReportedIds((prev) => [...prev, commentId]);
      }
    } catch {
      // ignore
    }
  }

  function renderNode(node: ThreadNode, depth = 0): React.ReactElement {
    const isReplyingHere = replyingToId === node.id;
    const isLiked = Boolean(node.liked_by_me);
    const isReported = reportedIds.includes(node.id);
    return (
      <div key={node.id} className={styles.threadNode}>
        <div className={`${styles.item} ${node.is_pinned ? styles.itemPinned : ''}`}>
          <div className={styles.itemTop}>
            <GitHubIdenticon seed={node.avatar_seed || node.author_name} size={32} />
            <div className={styles.meta}>
              <div className={styles.authorRow}>
                <span className={styles.authorName}>{node.author_name}</span>
                {Boolean(node.is_staff) && (
                  <span className={styles.staffBadge}>Staff</span>
                )}
                {Boolean(node.is_pinned) && (
                  <span className={styles.pinnedBadge}>Pinned</span>
                )}
              </div>
              <span className={styles.timestamp}>
                {node.created_at.slice(0, 16).replace('T', ' ')}
              </span>
            </div>
          </div>

          <div className={styles.bodyText}>{node.body}</div>

          <div className={styles.itemFooter}>
            <button
              type="button"
              className={`${styles.likeBtn} ${isLiked ? styles.likeBtnActive : ''}`}
              aria-pressed={isLiked}
              onClick={() => void toggleLike(node.id)}
            >
              <HeartIcon filled={isLiked} />
              <span>{node.like_count || 0}</span>
            </button>
            <button
              type="button"
              className={styles.replyBtn}
              onClick={() => {
                setReplyingToId(isReplyingHere ? null : node.id);
                setReplyBody('');
              }}
            >
              {isReplyingHere ? 'Cancel Reply' : 'Reply'}
            </button>
            <button
              type="button"
              className={styles.reportBtn}
              disabled={isReported}
              onClick={() => void reportComment(node.id)}
            >
              {isReported ? 'Reported' : 'Report'}
            </button>
          </div>

          {isReplyingHere && (
            <form
              className={`${styles.form} ${styles.replyBox}`}
              onSubmit={(e) => {
                e.preventDefault();
                void postComment(replyBody, node.id);
              }}
            >
              <textarea
                className={styles.textarea}
                required
                rows={2}
                placeholder={`Reply to ${node.author_name} as ${identity.username}...`}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
              />
              <div className={styles.formActions}>
                <button type="submit" className={styles.submitBtn}>
                  Post Reply
                </button>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setReplyingToId(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {node.replies.length > 0 && (
          <div className={depth < 3 ? styles.repliesWrap : styles.threadNode}>
            {node.replies.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {lightboxOverlay}
      {relatedSection}
      {feedbackWidget}
      <section className={styles.box} aria-label="Discussion">
      <div className={styles.headerRow}>
        <h3 className={styles.heading}>Discussion ({comments.length})</h3>
        <div
          className={styles.identityChip}
          title="Anonymous device identity saved in browser cache"
        >
          <GitHubIdenticon seed={identity.seed} size={22} />
          <span>Posting as</span>
          <span className={styles.identityName}>{identity.username}</span>
        </div>
      </div>

      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void postComment(body, null);
        }}
      >
        <textarea
          className={styles.textarea}
          required
          rows={3}
          placeholder="Share a question or tip about this guide (no account needed)..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className={styles.formActions}>
          <button type="submit" className={styles.submitBtn}>
            Post Comment
          </button>
          {statusMsg && <small>{statusMsg}</small>}
        </div>
      </form>

      {sortedTree.length > 0 && (
        <div className={styles.sortBar}>
          <div className={styles.sortGroup} role="group" aria-label="Sort comments">
            {(
              [
                ['popular', 'Popular'],
                ['newest', 'Newest'],
                ['oldest', 'Oldest'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`${styles.sortBtn} ${
                  sortMode === mode ? styles.sortBtnActive : ''
                }`}
                onClick={() => {
                  setSortMode(mode);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={styles.list}>
        {visibleRoots.map((root) => renderNode(root, 0))}
      </div>

      {remainingRoots > 0 && (
        <div className={styles.showMoreWrap}>
          <button
            type="button"
            className={styles.showMoreBtn}
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          >
            Show more comments ({remainingRoots} remaining)
          </button>
        </div>
      )}
      </section>
    </>
  );
}
