import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {AddressInfo} from 'node:net';
import {createCmsApp} from '../server.js';

async function runTests() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'docusaurus-cms-test-'));
  const docsDir = path.join(tmpRoot, 'docs');
  const uploadsDir = path.join(tmpRoot, 'uploads');
  const dbPath = path.join(tmpRoot, 'cms.db');
  fs.mkdirSync(docsDir, {recursive: true});

  const instance = createCmsApp({
    port: 0,
    nodeEnv: 'test',
    docsDir,
    uploadsDir,
    dbPath,
  });

  const server = await new Promise<ReturnType<typeof instance.app.listen>>(
    (resolve) => {
      const s = instance.app.listen(0, '127.0.0.1', () => resolve(s));
    },
  );
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  async function apiFetch(
    route: string,
    options: RequestInit = {},
    token?: string,
  ) {
    const headers: Record<string, string> = {
      ...(options.body instanceof FormData ? {} : {'Content-Type': 'application/json'}),
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
    };
    const res = await fetch(`${baseUrl}${route}`, {...options, headers});
    const body = await res.json().catch(() => ({}));
    return {status: res.status, headers: res.headers, body};
  }

  try {
    // 1. Health & security headers
    const health = await apiFetch('/health');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.headers.get('referrer-policy'), 'no-referrer');

    // 2. First user automatically becomes Admin; subsequent become Contributor
    const reg1 = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: 'founder',
        email: 'founder@example.com',
        password: 'StrongAdminPassword123!',
      }),
    });
    assert.equal(reg1.status, 201);
    assert.equal(reg1.body.user.role, 'admin');
    const adminToken = reg1.body.token as string;

    const reg2 = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: 'modcandidate',
        email: 'mod@example.com',
        password: 'StrongModPassword123!',
      }),
    });
    assert.equal(reg2.status, 201);
    assert.equal(reg2.body.user.role, 'contributor');
    const modUserId = reg2.body.user.id as number;
    const modToken = reg2.body.token as string;

    const reg3 = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: 'writer',
        email: 'writer@example.com',
        password: 'StrongWriterPassword123!',
      }),
    });
    assert.equal(reg3.status, 201);
    assert.equal(reg3.body.user.role, 'contributor');
    const writerToken = reg3.body.token as string;

    // 3. Contributor post submission -> pending_approval (cannot directly publish)
    const ctRes = await apiFetch('/content-types', {}, adminToken);
    const firstCtId = ctRes.body.contentTypes[0].id as number;

    const contribPost = await apiFetch(
      '/posts',
      {
        method: 'POST',
        body: JSON.stringify({
          content_type_id: firstCtId,
          slug: 'solar-battery-tips',
          title: 'LiFePO4 Battery Tips for PH Homes',
          excerpt: 'How to size 51.2V batteries',
          body_mdx: '# LiFePO4 Tips\n\nUse 80% DoD for longevity.',
          status: 'published',
          comments_enabled: true,
        }),
      },
      writerToken,
    );
    assert.equal(contribPost.status, 201);
    assert.equal(contribPost.body.post.status, 'pending_approval');
    const postId = contribPost.body.post.id as number;

    // 4. Admin promotes User 2 to Moderator
    const promoteRes = await apiFetch(
      `/users/${modUserId}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({role: 'moderator'}),
      },
      adminToken,
    );
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.user.role, 'moderator');

    // Moderator does NOT see emails in /users and cannot access /permissions
    const modUsers = await apiFetch('/users', {}, modToken);
    assert.equal(modUsers.status, 200);
    assert.equal(modUsers.body.users[0].email, undefined);

    const modPerms = await apiFetch('/permissions', {}, modToken);
    assert.equal(modPerms.status, 403);
    const contribPerms = await apiFetch('/permissions', {}, writerToken);
    assert.equal(contribPerms.status, 403);

    // Custom Content Type writes _category_.json with exact label
    const newCt = await apiFetch(
      '/content-types',
      {
        method: 'POST',
        body: JSON.stringify({
          name: '6. Home Assistant Guide',
          slug: 'home-assistant',
          directory: '06-home-assistant',
          default_view: 'table',
        }),
      },
      adminToken,
    );
    assert.equal(newCt.status, 201);
    const catJson = JSON.parse(
      fs.readFileSync(path.join(docsDir, '06-home-assistant', '_category_.json'), 'utf-8'),
    );
    assert.equal(catJson.label, '6. Home Assistant Guide');

    // 5. Moderator approves & publishes Contributor's post -> syncs to docsDir
    const reviewRes = await apiFetch(
      `/posts/${postId}/review`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision: 'approve_publish',
          review_notes: 'Great guide!',
        }),
      },
      modToken,
    );
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.body.post.status, 'published');
    assert.ok(fs.existsSync(path.join(docsDir, reviewRes.body.post.file_path)));

    // 5b. Revision History & One-Click Restore
    const revsRes = await apiFetch(`/posts/${postId}/revisions`, {}, modToken);
    assert.equal(revsRes.status, 200);
    assert.ok(revsRes.body.revisions.length >= 2);
    const firstRevId = revsRes.body.revisions[revsRes.body.revisions.length - 1].id as number;

    const restoreRes = await apiFetch(
      `/posts/${postId}/revisions/${firstRevId}/restore`,
      {method: 'POST'},
      modToken,
    );
    assert.equal(restoreRes.status, 200);

    // 6. Full-text FTS5 & faceted search
    const searchRes = await apiFetch('/search?q=LiFePO4', {}, adminToken);
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.total >= 1);
    assert.ok(Array.isArray(searchRes.body.facets.contentTypes));

    // 7. Per-post comments & threaded replies (enabled -> succeeds; disabled -> 403)
    const commentOk = await apiFetch('/comments', {
      method: 'POST',
      body: JSON.stringify({
        post_id: postId,
        author_name: 'SolarFinch-4821',
        avatar_seed: 'seed-finch-1',
        body: 'Super helpful battery guide!',
      }),
    });
    assert.equal(commentOk.status, 201);
    const parentCommentId = commentOk.body.comment.id as number;

    const replyOk = await apiFetch('/comments', {
      method: 'POST',
      body: JSON.stringify({
        post_id: postId,
        parent_id: parentCommentId,
        author_name: 'AmberKite-9102',
        avatar_seed: 'seed-kite-2',
        body: 'Agreed, 80% DoD works great!',
      }),
    });
    assert.equal(replyOk.status, 201);
    assert.equal(replyOk.body.comment.parent_id, parentCommentId);

    const likeOn = await apiFetch(`/comments/${parentCommentId}/like`, {
      method: 'POST',
      body: JSON.stringify({voter_seed: 'seed-kite-2'}),
    });
    assert.equal(likeOn.status, 200);
    assert.equal(likeOn.body.liked, true);
    assert.equal(likeOn.body.like_count, 1);

    const likeOff = await apiFetch(`/comments/${parentCommentId}/like`, {
      method: 'POST',
      body: JSON.stringify({voter_seed: 'seed-kite-2'}),
    });
    assert.equal(likeOff.status, 200);
    assert.equal(likeOff.body.liked, false);
    assert.equal(likeOff.body.like_count, 0);

    await apiFetch(
      `/posts/${postId}`,
      {
        method: 'PUT',
        body: JSON.stringify({comments_enabled: false}),
      },
      modToken,
    );
    const commentBlocked = await apiFetch('/comments', {
      method: 'POST',
      body: JSON.stringify({
        post_id: postId,
        author_name: 'Maria',
        body: 'Should be blocked',
      }),
    });
    assert.equal(commentBlocked.status, 403);

    // 8. Scheduling (one-off due immediately + recurring cron)
    const draftPost = await apiFetch(
      '/posts',
      {
        method: 'POST',
        body: JSON.stringify({
          content_type_id: firstCtId,
          slug: 'scheduled-guide',
          title: 'Scheduled Solar Guide',
          body_mdx: '# Scheduled\n\nAuto published.',
          status: 'draft',
        }),
      },
      adminToken,
    );
    const schedPostId = draftPost.body.post.id as number;
    const schedCreate = await apiFetch(
      '/schedules',
      {
        method: 'POST',
        body: JSON.stringify({
          post_id: schedPostId,
          action: 'publish',
          schedule_type: 'once',
          run_at: new Date(Date.now() - 1000).toISOString(),
        }),
      },
      adminToken,
    );
    assert.equal(schedCreate.status, 201);

    const runNow = await apiFetch('/schedules/run-now', {method: 'POST'}, adminToken);
    assert.equal(runNow.status, 200);
    assert.equal(runNow.body.executed, 1);

    const cronSched = await apiFetch(
      '/schedules',
      {
        method: 'POST',
        body: JSON.stringify({
          post_id: schedPostId,
          action: 'publish',
          schedule_type: 'recurring',
          cron_expr: '0 9 * * 1',
        }),
      },
      adminToken,
    );
    assert.equal(cronSched.status, 201);
    assert.ok(cronSched.body.schedule.next_run_at);

    // 9. Media upload (local) & bulk delete
    const fd = new FormData();
    fd.append('files', new Blob(['hello solar'], {type: 'text/plain'}), 'notes.txt');
    const upRes = await apiFetch('/media/upload', {method: 'POST', body: fd}, adminToken);
    assert.equal(upRes.status, 201);
    assert.equal(upRes.body.media.length, 1);
    const mediaId = upRes.body.media[0].id as number;

    const delMedia = await apiFetch(
      '/media/bulk-delete',
      {method: 'POST', body: JSON.stringify({ids: [mediaId]})},
      adminToken,
    );
    assert.equal(delMedia.status, 200);
    assert.equal(delMedia.body.deleted, 1);

    // 10. Admin Hand-Down (Transfer Admin to Moderator)
    const transferRes = await apiFetch(
      '/users/transfer-admin',
      {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: modUserId,
          currentPassword: 'StrongAdminPassword123!',
          newRoleForSelf: 'moderator',
        }),
      },
      adminToken,
    );
    assert.equal(transferRes.status, 200);

    const newAdminMe = await apiFetch('/auth/me', {}, modToken);
    assert.equal(newAdminMe.body.user.role, 'admin');
    const oldAdminMe = await apiFetch('/auth/me', {}, adminToken);
    assert.equal(oldAdminMe.body.user.role, 'moderator');

    // 11. Analytics summary + Helpful Feedback + Audit Log + Backup Snapshot + Reorder
    await apiFetch('/feedback', {
      method: 'POST',
      body: JSON.stringify({
        post_slug: 'solar-battery-tips',
        voter_seed: 'reader-seed-1',
        helpful: true,
        note: 'Clear explanation!',
      }),
    });

    const auditRes = await apiFetch('/audit-logs', {}, modToken);
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.body.logs.length >= 1);

    const bkpRes = await apiFetch('/backups/create', {method: 'POST'}, modToken);
    assert.equal(bkpRes.status, 201);
    assert.ok(bkpRes.body.filename.endsWith('.tar.gz'));

    await apiFetch('/analytics/track', {
      method: 'POST',
      body: JSON.stringify({path: '/docs/intro', event_type: 'page_view'}),
    });
    const analytics = await apiFetch('/analytics/summary', {}, modToken);
    assert.equal(analytics.status, 200);
    assert.ok(analytics.body.totals.pageViews >= 1);
    assert.ok(analytics.body.totals.searches >= 1);
    assert.equal(analytics.body.feedback.helpfulCount, 1);

    // 12. Power Pack Features (#2-#20): 2FA, Sessions, Draft Preview, Redirects, Templates, Clone, Bulk, Feeds, Broken Links, API Keys
    const sessionsRes = await apiFetch('/auth/sessions', {}, modToken);
    assert.equal(sessionsRes.status, 200);
    assert.ok(sessionsRes.body.sessions.length >= 1);

    const setup2fa = await apiFetch('/auth/2fa/setup', {method: 'POST'}, modToken);
    assert.equal(setup2fa.status, 200);
    assert.ok(setup2fa.body.secret && setup2fa.body.qrDataUrl.startsWith('data:image/png'));

    const previewTok = await apiFetch(`/posts/${postId}/preview-token`, {method: 'POST'}, modToken);
    assert.equal(previewTok.status, 200);
    const previewGet = await apiFetch(`/preview/${previewTok.body.token}`);
    assert.equal(previewGet.status, 200);
    assert.equal(previewGet.body.post.id, postId);

    const rootUrl = `http://127.0.0.1:${port}`;
    const redirCreate = await apiFetch(
      '/redirects',
      {method: 'POST', body: JSON.stringify({from_path: '/old-solar', to_path: '/docs/intro', status_code: 301})},
      modToken,
    );
    assert.equal(redirCreate.status, 201);
    const redirHit = await fetch(`${rootUrl}/old-solar`, {redirect: 'manual'});
    assert.equal(redirHit.status, 301);
    assert.equal(redirHit.headers.get('location'), '/docs/intro');

    const tplRes = await apiFetch(
      '/templates',
      {method: 'POST', body: JSON.stringify({name: 'Inverter Review', description: 'Standard review', body_mdx: '# Review\n', frontmatter_json: '{}'})},
      modToken,
    );
    assert.equal(tplRes.status, 201);

    const cloneRes = await apiFetch(`/posts/${postId}/clone`, {method: 'POST'}, modToken);
    assert.equal(cloneRes.status, 201);
    const clonedId = cloneRes.body.post.id as number;

    const bulkRes = await apiFetch(
      '/posts/bulk',
      {method: 'POST', body: JSON.stringify({ids: [clonedId], action: 'comments_off'})},
      modToken,
    );
    assert.equal(bulkRes.status, 200);
    assert.equal(bulkRes.body.affected, 1);

    const brokenRes = await apiFetch('/audit/broken-links', {}, modToken);
    assert.equal(brokenRes.status, 200);
    assert.ok(brokenRes.body.scannedPosts >= 1);

    const unusedRes = await apiFetch('/media/unused', {}, modToken);
    assert.equal(unusedRes.status, 200);

    const rssRes = await fetch(`${rootUrl}/rss.xml`);
    assert.equal(rssRes.status, 200);
    assert.ok((await rssRes.text()).includes('<rss version="2.0">'));

    const jsonFeed = await apiFetch('/public/feed.json');
    assert.equal(jsonFeed.status, 200);
    assert.ok(Array.isArray(jsonFeed.body.items));

    const apiKeyCreate = await apiFetch(
      '/api-keys',
      {method: 'POST', body: JSON.stringify({name: 'Home Assistant'})},
      modToken,
    );
    assert.equal(apiKeyCreate.status, 201);
    const rawKey = apiKeyCreate.body.raw_key as string;
    const keyAuthGet = await fetch(`${baseUrl}/posts`, {
      headers: {'X-API-Key': rawKey},
    });
    assert.equal(keyAuthGet.status, 200);
    // Read-only key must NOT allow write POST
    const keyAuthPost = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: {'X-API-Key': rawKey, 'Content-Type': 'application/json'},
      body: JSON.stringify({title: 'Blocked'}),
    });
    assert.equal(keyAuthPost.status, 401);

    // 13. Server & Whitelabel Integrations (#1 S3 config, #4 Git config, #8 AI config, #9 Passkey options, #10 Proxy headers)
    const stCfg = await apiFetch('/storage/config', {}, modToken);
    assert.equal(stCfg.status, 200);
    const stSave = await apiFetch(
      '/storage/config',
      {
        method: 'PUT',
        body: JSON.stringify({
          storageProvider: 'local',
          s3: {endpoint: 'http://minio:9000', bucket: 'docs-media', forcePathStyle: true},
        }),
      },
      modToken,
    );
    assert.equal(stSave.status, 200);

    const gitCfg = await apiFetch('/git/config', {}, modToken);
    assert.equal(gitCfg.status, 200);

    const aiCfg = await apiFetch('/ai/config', {}, modToken);
    assert.equal(aiCfg.status, 200);

    const pkRegOpts = await apiFetch('/auth/passkeys/register/options', {method: 'POST'}, modToken);
    assert.equal(pkRegOpts.status, 200);
    assert.ok(pkRegOpts.body.options.challenge);

    const pkLoginOpts = await apiFetch('/auth/passkeys/login/options', {
      method: 'POST',
      headers: {'CF-Connecting-IP': '203.0.113.42'},
      body: JSON.stringify({}),
    });
    assert.equal(pkLoginOpts.status, 200);
    assert.ok(pkLoginOpts.body.options.challenge);

    // 14. Security Hardening: CSP header, SSRF block, and disable public registration
    assert.ok(health.headers.get('content-security-policy')?.includes("object-src 'none'"));
    const ssrfTry = await apiFetch(
      '/ai/config',
      {method: 'PUT', body: JSON.stringify({baseUrl: 'http://169.254.169.254/latest/meta-data'})},
      modToken,
    );
    assert.equal(ssrfTry.status, 400);

    await apiFetch(
      '/settings',
      {method: 'PUT', body: JSON.stringify({registration_enabled: false})},
      modToken,
    );
    const blockedReg = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: 'intruder',
        email: 'intruder@example.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(blockedReg.status, 403);

    // 15. Live Watchers, Rate History, SSRF guard & Community Requests
    const badWatcher = await apiFetch(
      '/watchers',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Bad SSRF',
          slug: 'bad-ssrf',
          source_url: 'http://169.254.169.254/latest/meta-data',
          extractor_type: 'json_path',
        }),
      },
      modToken,
    );
    assert.equal(badWatcher.status, 400);

    const wCreate = await apiFetch(
      '/watchers',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Iligan Light',
          slug: 'iligan-light',
          group_slug: 'ph-grid-rates',
          extractor_type: 'manual',
          prefix: '₱',
          suffix: '/kWh',
          decimals: 4,
        }),
      },
      modToken,
    );
    assert.equal(wCreate.status, 201);
    const wId = wCreate.body.watcher.id as number;

    await apiFetch(
      `/watchers/${wId}/history`,
      {method: 'POST', body: JSON.stringify({period_label: '2026-10', numeric_value: 14.1894})},
      modToken,
    );
    await apiFetch(
      `/watchers/${wId}/history`,
      {method: 'POST', body: JSON.stringify({period_label: '2026-11', numeric_value: 13.9845})},
      modToken,
    );

    const pubWatchers = await apiFetch('/public/watchers?slug=iligan-light');
    assert.equal(pubWatchers.status, 200);
    assert.equal(pubWatchers.body.watchers[0].current_value, 13.9845);
    assert.equal(pubWatchers.body.watchers[0].delta, -0.2049);
    assert.equal(pubWatchers.body.watchers[0].history.length, 2);

    const reqSub = await apiFetch('/public/watchers/request', {
      method: 'POST',
      body: JSON.stringify({provider_name: 'VECO', website_url: 'https://visayanelectric.com'}),
    });
    assert.equal(reqSub.status, 201);
    const reqList = await apiFetch('/watcher-requests', {}, modToken);
    assert.equal(reqList.status, 200);
    assert.ok(reqList.body.requests.length >= 1);

    // 16. Production Upgrades & Features #1, #2, #3
    // Deep /api/health readiness check
    const deepHealth = await apiFetch('/health');
    assert.equal(deepHealth.status, 200);
    assert.equal(deepHealth.body.dbOk, true);
    assert.equal(typeof deepHealth.body.memoryRssMb, 'number');

    // Pre-build MDX syntax validator (#8)
    const badMdx = await apiFetch(
      '/posts/validate-mdx',
      {method: 'POST', body: JSON.stringify({body_mdx: '<!-- broken -->\n<LiveCounter id="x">'})},
      adminToken,
    );
    assert.equal(badMdx.status, 200);
    assert.equal(badMdx.body.valid, false);
    assert.ok(badMdx.body.issues.length >= 2);

    const goodMdx = await apiFetch(
      '/posts/validate-mdx',
      {method: 'POST', body: JSON.stringify({body_mdx: '# Clean Guide\n\n<LiveCounter id="iligan-light" compact />'})},
      adminToken,
    );
    assert.equal(goodMdx.status, 200);
    assert.equal(goodMdx.body.valid, true);

    // Zero-Result Search Tracker (Feature #2)
    const emptySearch = await apiFetch('/search?q=nonexistent_topic_xyz999');
    assert.equal(emptySearch.status, 200);
    assert.equal(emptySearch.body.total, 0);
    const analyticsAfter = await apiFetch('/analytics/summary', {}, adminToken);
    assert.equal(analyticsAfter.status, 200);
    assert.ok(
      analyticsAfter.body.zeroResultSearches.some(
        (z: {query: string}) => z.query === 'nonexistent_topic_xyz999',
      ),
    );

    // Auto-Generated OpenGraph PNG Social Card + robots.txt + sitemap.xml (Feature #3)
    const ogRes = await fetch(`http://127.0.0.1:${port}/api/public/og/solar-battery-tips.png`);
    assert.equal(ogRes.status, 200);
    assert.equal(ogRes.headers.get('content-type'), 'image/png');
    const ogBuf = Buffer.from(await ogRes.arrayBuffer());
    assert.equal(ogBuf[0], 0x89);
    assert.equal(ogBuf[1], 0x50);

    const robotsRes = await fetch(`http://127.0.0.1:${port}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    assert.ok((await robotsRes.text()).includes('Sitemap:'));

    const sitemapRes = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    assert.ok((await sitemapRes.text()).includes('<urlset'));

    // Schedule calendar endpoint (Feature #1)
    const calRes = await apiFetch('/schedules/calendar', {}, adminToken);
    assert.equal(calRes.status, 200);
    assert.ok(Array.isArray(calRes.body.events));

    // 17. Snippets (#4), Glossary (#9), and System Telemetry (#15)
    const snCreate = await apiFetch(
      '/snippets',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Safety Notice',
          slug: 'safety-notice',
          content_mdx: ':::warning\nTurn off main breaker before wiring.\n:::',
        }),
      },
      adminToken,
    );
    assert.equal(snCreate.status, 201);
    const snList = await apiFetch('/snippets', {}, adminToken);
    assert.ok(snList.body.snippets.some((s: {slug: string}) => s.slug === 'safety-notice'));

    const gCreate = await apiFetch(
      '/glossary',
      {
        method: 'POST',
        body: JSON.stringify({
          term: 'MPPT',
          definition: 'Maximum Power Point Tracking solar charge controller.',
          category: 'Solar',
        }),
      },
      adminToken,
    );
    assert.equal(gCreate.status, 201);
    const gPub = await apiFetch('/public/glossary');
    assert.equal(gPub.status, 200);
    assert.ok(gPub.body.terms.some((t: {term: string}) => t.term === 'MPPT'));

    const telHealth = await apiFetch('/health');
    assert.equal(typeof telHealth.body.htmlCacheEntries, 'number');
    assert.equal(typeof telHealth.body.activeBuildSlot, 'string');

    console.log('ALL 17 PRODUCTION + LIVE PREVIEW + SNIPPETS + GLOSSARY + CALCULATORS + SECURITY TESTS PASSED!');
  } finally {
    server.close();
    instance.close();
    fs.rmSync(tmpRoot, {recursive: true, force: true});
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
