FROM node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build

RUN npm install -g corepack@0.36.0 && corepack enable && corepack prepare pnpm@12.23.0 --activate
WORKDIR /app

# Manifests first for layer caching (all workspace manifests are required
# for a frozen-lockfile install, even for packages we don't install).
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @loomkeep/api...

COPY packages/shared packages/shared
COPY apps/api apps/api
COPY scripts/third-party-notices.mjs scripts/
RUN pnpm --filter @loomkeep/shared build \
  && pnpm --filter @loomkeep/api exec prisma generate \
  && pnpm --filter @loomkeep/api build

# `pnpm install --prod` alone isn't enough here: this is a pnpm workspace, and
# the workspace's shared virtual store (node_modules/.pnpm) keeps every
# package ever resolved for the monorepo's single lockfile — including huge
# unrelated trees of apps/web's — even after devDependencies are pruned from
# apps/api's own symlinks. `pnpm deploy` instead materializes only @loomkeep/api's actual
# production dependency graph as real files, which is what keeps the runtime
# image from smuggling in gigabytes of unrelated workspace packages.
RUN pnpm --filter @loomkeep/api deploy --prod --legacy /app/deploy

# The licenses of every production dependency, shipped with the image they
# are part of (LEG-12): /app/deploy/THIRD_PARTY_NOTICES.txt.
RUN node scripts/third-party-notices.mjs @loomkeep/api --prod \
  > /app/deploy/THIRD_PARTY_NOTICES.txt

# `pnpm deploy` rebuilds node_modules from the store from scratch, so it
# doesn't carry over the Prisma Client generated above — regenerate it here.
RUN cd /app/deploy && node_modules/.bin/prisma generate --generator client

FROM node:26-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5

# postgresql18-client matches the postgres:18-alpine server in docker-compose.yml
# — pg_dump/psql (admin backup & restore) shell out to it via BackupService.
# age encrypts every dump before it touches disk — same service. su-exec
# lets the entrypoint drop from root to `node` (see docker-entrypoint.sh).
RUN apk upgrade --no-cache \
  && apk add --no-cache postgresql18-client age su-exec \
  && rm -rf /usr/local/lib/node_modules/npm \
    /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm \
    /usr/local/bin/npx \
    /usr/local/bin/corepack \
    /usr/local/bin/pnpm \
    /usr/local/bin/yarn
WORKDIR /app

# `--legacy` deploy links @loomkeep/shared as a relative symlink
# (deploy/node_modules/@loomkeep/shared -> ../../../packages/shared) rather
# than copying it in, so `deploy`'s directory depth relative to
# `packages/shared` has to be preserved here — the deploy output can't be
# flattened into /app directly.
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/deploy ./deploy
WORKDIR /app/deploy

# Declared this late (after every expensive COPY/RUN step) on purpose: the
# value changes on every single deploy, and an ARG/ENV pair placed earlier
# would invalidate every layer below it — Docker's cache would never hit for
# the slow pnpm install/build steps above. Exposed via GET
# /api/public-stats/summary (see src/admin/public-stats.controller.ts) so
# the Homepage "Version" widget can show what's actually running.
ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA

EXPOSE 3000

# The API runs as `node`, not root: the entrypoint only hands it the backup
# volume first. A plain `USER node` would leave an existing volume, created
# while the image ran as root, unwritable.
COPY --chmod=755 apps/api/docker-entrypoint.sh /usr/local/bin/loomkeep-entrypoint.sh
COPY --chmod=755 apps/api/pre-migration-backup.sh ./pre-migration-backup.sh
ENTRYPOINT ["/usr/local/bin/loomkeep-entrypoint.sh"]

# Migrations run at boot so a self-host upgrade is just "pull + up", after
# a dump of the database when any is pending (pre-migration-backup.sh).
# The build nests output under dist/src (prisma.config.ts at the api root
# widens tsc's rootDir), so the entrypoint is dist/src/main.js. Calling the
# local binary directly (rather than `pnpm exec`) means the runtime image
# doesn't need pnpm installed at all. `exec` hands PID 1 over to node: sh
# doesn't relay SIGTERM, so without it `docker stop` killed the API after its
# 10 s grace period, before the shutdown hooks (main.ts) could run.
CMD ["sh", "-c", "./pre-migration-backup.sh && node_modules/.bin/prisma migrate deploy && exec node dist/src/main.js"]
