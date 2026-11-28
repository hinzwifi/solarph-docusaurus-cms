# SolarPH Handbook & Self-Hosted Docusaurus CMS

A complete, self-hosted **Docusaurus + CMS** platform powered by **SQLite (with FTS5 full-text search)**, **Argon2id authentication**, **role-based governance**, **visual MDX editing**, **multi-provider media storage (Local / AWS S3 / Cloudflare R2)**, **content scheduling**, **analytics**, and **optional per-post comments**.

## Features

- **Configurable Content Types & Views**: Create custom content types mapped to Docusaurus `docs/` folders and switch between **Table**, **Grid**, and **Kanban** views.
- **Visual MDX Editor**: Rich formatting toolbar, syntax-highlighted code blocks (`highlight.js`), live sanitized preview, frontmatter JSON editor, and direct Media Library insertion.
- **Media Manager**: Drag-and-drop multi-file uploads, bulk selection/delete, and one-click MDX image links.
- **Multi-Provider File Storage**: Self-hosted local `/uploads` storage, **AWS S3**, and **Cloudflare R2**.
- **Fast Full-Text & Faceted Search**: SQLite FTS5 BM25 ranking with instant facets by content type, status, and comment settings.
- **Mobile-Native Responsive UI**: Dynamic viewport shell (`100dvh`), collapsible drawer, bottom navigation bar, safe-area padding, and touch-optimized controls.
- **Authentication & Role Governance (Argon2id)**:
  - The **first registered user** is automatically assigned **Admin**.
  - All subsequent registrations default to **Contributor**.
  - Admins can **promote Contributors to Moderator** (or demote Moderators).
  - Admins can **hand down (transfer) Admin ownership** to an active Moderator with password confirmation.
  - Contributors save drafts or submit posts as **Pending Approval**; Moderators and Admins review, approve/publish (syncing to `docs/`), or reject with notes.
- **Granular Permissions**: Per-role, per-content-type permission matrix (`Create`, `Read`, `Update`, `Delete`, `Publish`, `Moderate`).
- **Scheduling**: Schedule one-off publish/unpublish dates or recurring 5-field cron jobs.
- **Per-Post Optional Comments**: Toggle comments on or off per post; integrated into every Docusaurus doc page via `<CmsComments />`.
- **Built-In Analytics**: Tracks page views, search queries, and comment activity with daily trend charts.
- **Self-Hosted SQLite + Docker**: Zero external database required; ships with multi-stage `Dockerfile` and `docker-compose.yml`.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build -d
```

- **Docusaurus Site:** `http://localhost:4000/`
- **CMS Admin UI:** `http://localhost:4000/admin/`

On first visit to `/admin/`, register your first account — it is automatically promoted to **Admin**.

## Local Development

```bash
# 1. Build Docusaurus docs
npm install
npm run build

# 2. Build & run CMS server (serves both Docusaurus + /admin + /api)
cd cms
npm install
npm --prefix web install
npm run build
npm start
```

## Security Standards

- **Argon2id** (`memoryCost: 65536 KB`, `timeCost: 3`, `parallelism: 4`) for all user passwords.
- **HTTP-only `SameSite=Lax` sessions** with BLAKE2b token digests.
- **Rate limiting** on auth endpoints (5 attempts per 15 minutes per IP) and strict defensive HTTP headers.
- **Parameterized SQLite queries** throughout and `0600` file permissions on the SQLite database.
