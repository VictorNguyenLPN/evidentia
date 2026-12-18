## Set global build ENV
ARG NODEJS_VERSION="24"

## Base image for all building stages
FROM node:${NODEJS_VERSION}-slim AS base

ARG USE_CN_MIRROR

ENV DEBIAN_FRONTEND="noninteractive"

RUN set -e && \
    if [ "${USE_CN_MIRROR:-false}" = "true" ]; then \
        sed -i "s/deb.debian.org/mirrors.ustc.edu.cn/g" "/etc/apt/sources.list.d/debian.sources"; \
    fi && \
    apt update && \
    apt install ca-certificates proxychains-ng -qy && \
    rm -rf /tmp/* /var/lib/apt/lists/* /var/tmp/*

## Builder image, install all the dependencies and build the app
FROM base AS builder

ARG USE_CN_MIRROR
ARG NEXT_PUBLIC_BASE_PATH
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_ANALYTICS_UMAMI
ARG NEXT_PUBLIC_UMAMI_SCRIPT_URL
ARG NEXT_PUBLIC_UMAMI_WEBSITE_ID
ARG FEATURE_FLAGS
ARG APP_URL="http://localhost:3210"

ENV NEXT_PUBLIC_BASE_PATH="${NEXT_PUBLIC_BASE_PATH}" \
    FEATURE_FLAGS="${FEATURE_FLAGS}"

ENV APP_URL="${APP_URL}" \
    DATABASE_DRIVER="node" \
    DATABASE_URL="postgres://postgres:password@localhost:5432/postgres" \
    KEY_VAULTS_SECRET="use-for-build" \
    AUTH_SECRET="use-for-build"

# Sentry
ENV NEXT_PUBLIC_SENTRY_DSN="${NEXT_PUBLIC_SENTRY_DSN}" \
    SENTRY_ORG="" \
    SENTRY_PROJECT=""

# Umami
ENV NEXT_PUBLIC_ANALYTICS_UMAMI="${NEXT_PUBLIC_ANALYTICS_UMAMI}" \
    NEXT_PUBLIC_UMAMI_SCRIPT_URL="${NEXT_PUBLIC_UMAMI_SCRIPT_URL}" \
    NEXT_PUBLIC_UMAMI_WEBSITE_ID="${NEXT_PUBLIC_UMAMI_WEBSITE_ID}"

# Node
ENV NODE_OPTIONS="--max-old-space-size=8192"

WORKDIR /app

COPY package.json pnpm-workspace.yaml ./
COPY .npmrc ./
COPY packages ./packages
COPY patches ./patches
# workspace manifests must exist before pnpm i so --filter can resolve them
COPY apps/auth/package.json ./apps/auth/package.json
COPY apps/server/package.json ./apps/server/package.json
COPY e2e/package.json ./e2e/package.json

# Resolve runtime script dependencies from the same workspace install as the app.
RUN set -e && \
    if [ "${USE_CN_MIRROR:-false}" = "true" ]; then \
        export SENTRYCLI_CDNURL="https://npmmirror.com/mirrors/sentry-cli"; \
        npm config set registry "https://registry.npmmirror.com/"; \
        echo 'canvas_binary_host_mirror=https://npmmirror.com/mirrors/canvas' >> .npmrc; \
    fi && \
    export COREPACK_NPM_REGISTRY=$(npm config get registry | sed 's/\/$//') && \
    npm i -g corepack@0.35.0 && \
    corepack enable && \
    corepack install && \
    pnpm i

COPY . .

# Prebuild: env checks (checkDeprecatedAuth, checkRequiredEnvVars, printEnvInfo)
RUN pnpm exec tsx scripts/dockerPrebuild.mts

# run build standalone for docker version
RUN npm run build:docker
RUN npm run build:admin
RUN pnpm exec esbuild --bundle --platform=node --format=cjs --out-extension:.js=.cjs --outdir=/app/runtime-scripts \
    docker=scripts/migrateServerDB/docker.cjs \
    readiness=scripts/serverLauncher/readiness.cjs \
    fts-search-elasticsearch-reindex=scripts/elasticsearchReindex/index.ts \
    fts-search-elasticsearch-sync=scripts/elasticsearchSync/cli.ts \
    fts-search-ineligible-message-cleanup=scripts/elasticsearchCleanupIneligibleMessages/cli.ts \
    fts-search-pg-search-cleanup=scripts/pgSearchCleanup/index.ts

# Preserve SWC helpers referenced through pnpm virtual-store symlinks by Next.js.
RUN mkdir -p /runtime-deps && cp -a node_modules/.pnpm/@swc+helpers@* /runtime-deps/

## Install the keyword search runtime separately so it can be cached and tested.
FROM base AS public-law-python

COPY apps/server/src/services/publicLaw/bm25s/requirements.txt /tmp/public-law-requirements.txt
RUN set -e && \
    apt-get update && apt-get install -qy --no-install-recommends python3-venv && \
    python3 -m venv /opt/public-law-bm25 && \
    /opt/public-law-bm25/bin/pip install --no-cache-dir -r /tmp/public-law-requirements.txt && \
    rm -rf /tmp/public-law-requirements.txt /var/lib/apt/lists/*

## Application image, copy all the files for production
FROM public-law-python AS app

RUN set -e && \
    ln -s /usr/local/bin/node /bin/node && \
    if [ ! -x /bin/proxychains ]; then ln -s /usr/bin/proxychains4 /bin/proxychains; fi

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder /app/.next/standalone /app/
COPY --from=builder /app/.next/static /app/.next/static
COPY --from=builder /app/apps/server/src/services/publicLaw/bm25s/worker.py /app/apps/server/src/services/publicLaw/bm25s/worker.py
# Copy SPA assets (Vite build output)
COPY --from=builder /app/public/_spa /app/public/_spa
COPY --from=builder /app/public/_spa-auth /app/public/_spa-auth
COPY --from=builder /app/apps/admin/dist/web /app/public/_spa-admin
COPY --from=builder /app/public/favicon.ico /app/public/_spa-admin/favicon.ico
# Copy database migrations
COPY --from=builder /app/packages/database/migrations /app/migrations
COPY --from=builder /app/runtime-scripts/ /app/

# copy dependencies
COPY --from=builder /runtime-deps/ /app/node_modules/.pnpm/

# Copy server launcher and shared scripts
COPY --from=builder /app/scripts/serverLauncher/startServer.js /app/startServer.js
COPY --from=builder /app/scripts/_shared /app/scripts/_shared

COPY --from=builder /app/docker-compose/deploy/docker-compose.yml \
  /app/docker-compose/deploy/docker-compose.host-proxy.yml \
  /app/docker-compose/deploy/Caddyfile \
  /app/docker-compose/deploy/evidentia.caddy \
  /app/docker-compose/deploy/searxng-settings.yml /app/evidentia-deploy/
COPY --from=builder /app/docker-compose/deploy/elasticsearch/ /app/evidentia-deploy/elasticsearch/

# /app/.elasticsearch-reindex is the default checkpoint directory of the Elasticsearch reindex
# command. Creating it here lets a Docker named volume mounted on it inherit nextjs ownership so
# the one-off Compose service can write checkpoints without running as root.
RUN set -e && \
    groupadd --gid 1001 nodejs && \
    useradd --uid 1001 --gid nodejs --no-create-home --home-dir /app nextjs && \
    mkdir -p /app/.elasticsearch-reindex && \
    chown -R nextjs:nodejs /app /etc/proxychains4.conf

## Production image, copy all the files and run next
FROM scratch

# Copy all the files from app, set the correct permission for prerender cache
COPY --from=app / /

ENV NODE_ENV="production" \
    NODE_OPTIONS="--dns-result-order=ipv4first --use-openssl-ca" \
    NODE_EXTRA_CA_CERTS="" \
    NODE_TLS_REJECT_UNAUTHORIZED="" \
    SSL_CERT_FILE="/etc/ssl/certs/ca-certificates.crt"

# Make the middleware rewrite through local as default
# refs: https://github.com/lobehub/lobehub/issues/5876
ENV MIDDLEWARE_REWRITE_THROUGH_LOCAL="1"

# set hostname to localhost
ENV HOSTNAME="0.0.0.0" \
    PORT="3210"

# Runtime secrets, providers and storage are supplied by the deployment environment.
ENV DATABASE_DRIVER="node" \
    PUBLIC_LAW_BM25_PYTHON="/opt/public-law-bm25/bin/python" \
    DISABLE_CANVAS="1" \
    DISABLE_MOBILE_AUTH="1" \
    DISABLE_MOBILE_TRPC="1" \
    DISABLE_EXCLUDED_WEBHOOKS="1" \
    DISABLE_EXCLUDED_WORKFLOWS="1" \
    DISABLE_EXCLUDED_DEVICE_ROUTES="1"

USER nextjs

EXPOSE 3210/tcp

ENTRYPOINT ["/bin/node"]

CMD ["/app/startServer.js"]
