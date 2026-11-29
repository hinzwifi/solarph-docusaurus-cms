# syntax=docker/dockerfile:1.7

# Stage 1: Build Docusaurus static site + CMS backend + CMS frontend
FROM node:24-slim AS builder

ENV NODE_OPTIONS="--dns-result-order=ipv4first"
ENV NPM_CONFIG_MAXSOCKETS="5"
ENV NPM_CONFIG_FETCH_RETRIES="5"
ENV NPM_CONFIG_FETCH_RETRY_MINTIMEOUT="20000"
ENV NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT="120000"

WORKDIR /app

# Install Docusaurus dependencies & build docs
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline
COPY docusaurus.config.ts sidebars.ts tsconfig.json site-branding.json ./
COPY docs ./docs
COPY src ./src
COPY static ./static
RUN CI=true NODE_OPTIONS="--max-old-space-size=2048" npx docusaurus build --no-minify

# Install CMS backend dependencies
WORKDIR /app/cms
COPY cms/package.json cms/package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline

# Install CMS frontend dependencies
WORKDIR /app/cms/web
COPY cms/web/package.json cms/web/package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline

# Copy CMS source and build both backend + frontend SPA
WORKDIR /app/cms
COPY cms/tsconfig.json ./
COPY cms/src ./src
COPY cms/web ./web
RUN npm run build

# Stage 2: Minimal production runtime
FROM node:24-slim AS runner

RUN apt-get update && \
    apt-get install -y --no-install-recommends git ca-certificates tesseract-ocr tesseract-ocr-eng && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production
ENV CMS_PORT=4000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/docusaurus.config.ts ./docusaurus.config.ts
COPY --from=builder /app/site-branding.json ./site-branding.json
COPY --from=builder /app/sidebars.ts ./sidebars.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/src ./src
COPY --from=builder /app/static ./static
COPY --from=builder /app/build ./build
COPY --from=builder /app/docs ./docs
COPY --from=builder /app/cms/package.json ./cms/package.json
COPY --from=builder /app/cms/node_modules ./cms/node_modules
COPY --from=builder /app/cms/dist ./cms/dist
COPY --from=builder /app/cms/web/dist ./cms/web/dist

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && \
    mkdir -p /app/data /app/uploads && chown -R node:node /app/data /app/uploads /app/docs

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "cms/dist/server.js"]
