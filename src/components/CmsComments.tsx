import React, {useEffect, useState} from 'react';
import styles from './CmsComments.module.css';

interface CommentRecord {
  id: number;
  author_name: string;
  body: string;
  created_at: string;
}

interface Props {
  postSlug: string;
}

export default function CmsComments({postSlug}: Props): React.ReactElement | null {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [authorName, setAuthorName] = useState('');
  const [body, setBody] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    const encoded = encodeURIComponent(postSlug);

    // Record page view analytics
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({path: `/docs/${postSlug}`, event_type: 'page_view'}),
    }).catch(() => {});

    fetch(`/api/comments?post_slug=${encoded}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {comments_enabled?: boolean; comments?: CommentRecord[]} | null) => {
        if (!active || !data) return;
        setEnabled(Boolean(data.comments_enabled));
        setComments(data.comments || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [postSlug]);

  if (!enabled) {
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg('');
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          post_slug: postSlug,
          author_name: authorName.trim(),
          body: body.trim(),
        }),
      });
      const data = (await res.json()) as {comment?: CommentRecord; error?: string};
      if (!res.ok) {
        setStatusMsg(data.error || 'Could not submit comment.');
        return;
      }
      if (data.comment) {
        setComments((prev) => [data.comment!, ...prev]);
      }
      setBody('');
      setStatusMsg('Comment posted.');
    } catch {
      setStatusMsg('CMS server is unavailable.');
    }
  }

  return (
    <section className={styles.box} aria-label="Comments">
      <h3 className={styles.heading}>Discussion ({comments.length})</h3>
      <form className={styles.form} onSubmit={(e) => void handleSubmit(e)}>
        <input
          className={styles.input}
          required
          placeholder="Your name"
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
        />
        <textarea
          className={styles.textarea}
          required
          rows={3}
          placeholder="Share a question or tip about this guide..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button type="submit" className={styles.submitBtn}>
          Post Comment
        </button>
        {statusMsg && <small>{statusMsg}</small>}
      </form>

      <div className={styles.list}>
        {comments.map((c) => (
          <div key={c.id} className={styles.item}>
            <div className={styles.meta}>
              <strong>{c.author_name}</strong> · {c.created_at.slice(0, 10)}
            </div>
            <div>{c.body}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
