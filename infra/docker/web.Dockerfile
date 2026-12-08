# syntax=docker/dockerfile:1
# Web image (DEPLOYMENT_GUIDE.md §4). Build from the repo root:
#   docker build -f infra/docker/web.Dockerfile --build-arg GIT_SHA=$(git rev-parse HEAD) -t whipl-web .
ARG NODE_IMAGE=node:26.14.0-alpine3.25@sha256:454d0b047f8c94058fee4e5c4c05c6ff84eb61989321c334cbb6f343f295a9eb
# Runtime base: same Alpine release as NODE_IMAGE, without npm/yarn/headers.
ARG ALPINE_IMAGE=alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1 LEFTHOOK=0 CI=true
RUN npm install -g pnpm@12.26.0 turbo@2.11.14 && npm cache clean --force
WORKDIR /repo

# Prune the monorepo to @whipl/web and its workspace dependencies.
FROM base AS prune
COPY . .
RUN turbo prune @whipl/web --docker

# Install from the pruned lockfile; this layer is cached until dependencies change.
FROM base AS build
COPY --from=prune /repo/out/json/ ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY --from=prune /repo/out/full/ ./
RUN turbo run build --filter=@whipl/web

FROM ${NODE_IMAGE} AS node

FROM ${ALPINE_IMAGE} AS runtime
# Only the Node binary and its shared libraries, copied from the pinned Node image.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/lib/libstdc++.so.6* /usr/lib/libgcc_s.so.1 /usr/lib/libatomic.so.1* /usr/lib/
RUN addgroup -g 1000 node && adduser -u 1000 -G node -s /sbin/nologin -D node && node --version
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.title="whipl-web" \
      org.opencontainers.image.source="https://github.com/ikadekrangga/whipl-app" \
      org.opencontainers.image.revision="${GIT_SHA}"
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
# Next.js standalone output: server.js plus only the traced production dependencies.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]
